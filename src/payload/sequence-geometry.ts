/** Checks where a published sequence puts its lifelines, blocks, notes and bars, and where its messages end. */
import type { Geometry, Point, Rect, SequenceGeometry, View } from '../contract.js'
import { messageLine, onOutline } from '../outline.js'
import { endWords, farWords } from '../sequence-words.js'
import { check, id, list, number, oneOf, optional, record, same, type Rule } from './check.js'
import { keepsBreaks, lines, point, position, rect } from './geometry.js'
import type { Inventory } from './sequence.js'

/** No sequence has more items than this, so none has more of any one mark. */
const most = 1000
const area = { ...rect, ...point }

/** Checks the numbers and text of a sequence's geometry by themselves. */
export const sequenceGeometry: Rule<SequenceGeometry> = record({
  lines: list(
    record({ part: id, x: position, top: position, bottom: position, ended: optional(record({ ...point, lines })) }),
    12,
    1,
  ),
  repeat: optional(position),
  names: optional(oneOf('row', 'staggered', 'scroll')),
  far: optional(list(record({ key: id, ...point, lines }), 60, 1)),
  frames: list(record({ ...area, level: number(0, 3), heading: record({ ...point, lines }) }), most),
  grounds: list(record(area), most),
  notes: list(record({ ...area, lines }), most),
  bars: list(record(area), most),
  states: list(record({ ...area, lines }), most),
  rows: list(record({ step: id, top: position, bottom: position }), 60),
})

const within = (value: number, start: number, length: number) => value >= start && value <= start + length

/** Each mark is drawn once for its item, inside the drawing. */
function checkAreas(areas: Rect[], keys: Iterable<string>, layout: Geometry, at: string) {
  same(
    areas.map((area) => area.id),
    new Set(keys),
    at,
  )
  for (const { x, y, w, h } of areas)
    check(x + w <= layout.width && y + h <= layout.height, at, 'Outside the prepared layout.')
}

function checkLines(layout: Geometry, view: View, found: Inventory, at: string) {
  const { lines } = layout.sequence!
  same(
    lines.map((line) => line.part),
    new Set(view.nodes.map((node) => node.id)),
    at,
  )
  const boxes = new Map(layout.boxes.map((box) => [box.id, box]))
  for (const { part, x, top, bottom, ended } of lines) {
    const box = boxes.get(part)!
    check(within(x, box.x, box.w) && top === box.y + box.h && top <= bottom && bottom <= layout.height, at)
    check(!!ended === found.ended.has(part), at)
    if (!ended) continue
    const { label } = view.nodes.find((node) => node.id === part)!
    check(keepsBreaks(ended.lines, endWords(label)), at)
    check(ended.x <= layout.width && ended.y + messageLine * (ended.lines.length - 1) <= layout.height, at)
  }
}

/** A message ends on its participant's lifeline, on a side of one of its bars, or on the part it creates. */
function checkEnds(layout: Geometry, view: View, found: Inventory, at: string) {
  const { lines, bars } = layout.sequence!
  const line = new Map(lines.map((line) => [line.part, line]))
  const box = new Map(layout.boxes.map((box) => [box.id, box]))
  const nodes = new Map(view.nodes.map((node) => [node.id, node]))
  const edges = new Map(view.edges.map((edge) => [edge.id, edge]))
  const meets = ({ x, y }: Point, part: string) => {
    const own = line.get(part)!
    return (
      (x === own.x && y >= own.top && y <= own.bottom) ||
      bars.some(
        (bar) =>
          found.bars.get(bar.id) === part && (x === bar.x || x === bar.x + bar.w) && within(y, bar.y, bar.h),
      ) ||
      (found.created.has(part) && onOutline(nodes.get(part)!.shape, box.get(part)!, { x, y }))
    )
  }
  for (const [i, { key, points }] of layout.routes.entries()) {
    const { from, to } = edges.get(key)!
    check(
      meets(points[0], from) && meets(points.at(-1)!, to),
      at + '.routes[' + i + ']',
      'Route misses its target.',
    )
  }
}

/** The words under a message name its far end, once, and only where the drawing scrolls. */
function checkFar(layout: Geometry, view: View, at: string) {
  const { far = [], names } = layout.sequence!
  const edges = new Map(view.edges.map((edge) => [edge.id, edge]))
  check(!far.length || names === 'scroll', at)
  for (const { key, x, y, lines } of far) {
    const edge = edges.get(key)
    check(edge && edges.delete(key) && lines.length && keepsBreaks(lines, farWords(view, edge)), at)
    check(x <= layout.width && y + messageLine * (lines.length - 1) <= layout.height, at)
  }
}

/**
 * Checks one drawing of a sequence against its items.
 *
 * @throws {Invalid} When it leaves out, adds or misplaces something the items say.
 */
export function checkSequenceGeometry(layout: Geometry, view: View, found: Inventory, at: string) {
  const here = at + '.sequence'
  const { frames, grounds, notes, bars, states, rows, repeat = 0 } = layout.sequence!
  checkLines(layout, view, found, here + '.lines')
  const names = layout.boxes.map((box) => box.y + box.h)
  const top = Math.min(...layout.boxes.map((box) => box.y))
  check(!repeat || repeat - top + Math.max(...names) <= layout.height, here + '.repeat')
  checkAreas(frames, found.branches.keys(), layout, here + '.frames')
  checkAreas(grounds, found.grounds, layout, here + '.grounds')
  checkAreas(notes, found.notes.keys(), layout, here + '.notes')
  checkAreas(bars, found.bars.keys(), layout, here + '.bars')
  checkAreas(states, found.states, layout, here + '.states')
  for (const { id, x, y, w, h, level, heading } of frames) {
    const branch = found.branches.get(id)!
    check(level === branch.level && keepsBreaks(heading.lines, branch.text), here + '.frames')
    check(within(heading.x, x, w) && within(heading.y, y, h), here + '.frames')
  }
  for (const note of notes) check(keepsBreaks(note.lines, found.notes.get(note.id)!), here + '.notes')
  const steps = new Set(view.story?.steps.map((step) => step.id))
  for (const { step, top, bottom } of rows)
    check(steps.delete(step) && top <= bottom && bottom <= layout.height, here + '.rows')
  checkFar(layout, view, here + '.far')
  checkEnds(layout, view, found, at)
}
