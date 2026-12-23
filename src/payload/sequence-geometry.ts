/** Checks where a published sequence puts its lifelines, blocks, notes and bars, and where its messages end. */
import type { Box, Geometry, Point, Rect, Route, SequenceGeometry, SequenceItem, View } from '../contract.js'
import { messageLine, onOutline } from '../outline.js'
import { endWords, farWords, stateWords } from '../sequence-words.js'
import { check, id, list, number, oneOf, optional, record, same, type Rule } from './check.js'
import { keepsBreaks, lines, point, position, rect } from './geometry.js'
import type { Inventory } from './sequence.js'

/** No sequence has more items than this, so none has more of any one mark. */
const most = 1000
const area = { ...rect, ...point }
const barWidth = 8
/** How far each bar inside another moves to the right. */
const barStep = 4
/** From the message that creates a participant down to its name, where names are small. */
const hang = 9

/** From a name down to the cross of a participant that ends with the message that creates it. */
const underName = 12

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

type Line = SequenceGeometry['lines'][number]

/** Whether a name hangs under the message that creates it, whose line then starts at that message. */
function hangs({ part, top }: Line, box: Box, layout: Geometry, found: Inventory) {
  return !!layout.sequence!.names && found.created.has(part) && top === box.y - hang
}

function checkLines(layout: Geometry, view: View, found: Inventory, at: string) {
  const { lines } = layout.sequence!
  same(
    lines.map((line) => line.part),
    new Set(view.nodes.map((node) => node.id)),
    at,
  )
  const boxes = new Map(layout.boxes.map((box) => [box.id, box]))
  for (const line of lines) {
    const { part, x, top, bottom, ended } = line
    const box = boxes.get(part)!
    check(within(x, box.x, box.w) && top <= bottom && bottom <= layout.height, at)
    const hanging = found.created.has(part) && !!layout.sequence!.names
    check(hanging ? hangs(line, box, layout, found) : top === box.y + box.h, at)
    check(!!ended === found.ended.has(part), at)
    if (!ended) continue
    checkCross(line, box, layout, view, found, at)
    const { label } = view.nodes.find((node) => node.id === part)!
    check(keepsBreaks(ended.lines, endWords(label)), at)
    check(ended.x <= layout.width && ended.y + messageLine * (ended.lines.length - 1) <= layout.height, at)
  }
}

/** A line with a cross stops at the last message its participant sends or receives. */
function checkCross({ part, bottom }: Line, box: Box, layout: Geometry, view: View, found: Inventory, at: string) {
  const last = view.edges.findLast((edge) => edge.from === part || edge.to === part)
  check(last, at)
  const { y } = layout.routes.find((route) => route.key === last.id)!.points.at(-1)!
  // One message can create a participant and end it. Its name is in the way, so the line can go on to below that.
  const lowest = found.created.get(part) === last.id ? Math.max(y, box.y + box.h + underName) : y
  check(bottom >= y && bottom <= lowest, at, 'A line ends away from its last message.')
}

/** A bar is on its own participant's line, and moves aside for each one that is open around it. */
function checkBars({ bars, lines }: SequenceGeometry, found: Inventory, at: string) {
  const line = new Map(lines.map((line) => [line.part, line.x]))
  for (const { id, x, w } of bars) {
    const { part, level } = found.bars.get(id)!
    check(w === barWidth && x === line.get(part)! - barWidth / 2 + barStep * level, at)
  }
}

/** A message ends on its participant's lifeline or a side of one of its bars. Only one that creates it meets its name. */
function checkEnds(layout: Geometry, view: View, found: Inventory, at: string) {
  const { lines, bars } = layout.sequence!
  const line = new Map(lines.map((line) => [line.part, line]))
  const box = new Map(layout.boxes.map((box) => [box.id, box]))
  const nodes = new Map(view.nodes.map((node) => [node.id, node]))
  const edges = new Map(view.edges.map((edge) => [edge.id, edge]))
  const meetsLine = ({ x, y }: Point, part: string) => {
    const own = line.get(part)!
    return (
      (x === own.x && y >= own.top && y <= own.bottom) ||
      bars.some(
        (bar) =>
          found.bars.get(bar.id)!.part === part &&
          (x === bar.x || x === bar.x + bar.w) &&
          within(y, bar.y, bar.h),
      )
    )
  }
  const arrives = (point: Point, part: string, key: string) => {
    if (found.created.get(part) !== key) return meetsLine(point, part)
    const [own, name] = [line.get(part)!, box.get(part)!]
    return hangs(own, name, layout, found)
      ? point.y === own.top && meetsLine(point, part)
      : onOutline(nodes.get(part)!.shape, name, point)
  }
  for (const [i, { key, points }] of layout.routes.entries()) {
    const { from, to } = edges.get(key)!
    check(
      meetsLine(points[0], from) && arrives(points.at(-1)!, to, key),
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

/** A displaced phone label also names the participant whose line it belongs to. */
function checkStates({ states, lines, names }: SequenceGeometry, view: View, at: string) {
  const labels = new Map(states.map((label) => [label.id, label]))
  function visit(items: SequenceItem[]) {
    for (const item of items) {
      if (item.type === 'ground') visit(item.items)
      if (item.type === 'block') for (const branch of item.branches) visit(branch.items)
      if (item.type !== 'state') continue
      const label = labels.get(item.key)!
      const line = lines.find((line) => line.part === item.part)!
      const displaced = names && label.x + label.w / 2 !== line.x
      const name = displaced ? view.nodes.find((node) => node.id === item.part)!.label : undefined
      // A still without a story can carry the original short label even when it sits off center.
      const short = !view.story && keepsBreaks(label.lines, stateWords(item.state, item.detail))
      check(short || keepsBreaks(label.lines, stateWords(item.state, item.detail, name)), at)
    }
  }
  visit(view.sequence!.items)
}

/** How far a phone frame’s color extends below its outline. */
export const phoneFrameOffset = 6

/**
 * The rows occupied by a message, including every turn of a loop and every line of its label.
 * @param headRoom - Half an arrowhead in pixels. Layout measures its margins from the line itself.
 */
export function messageBounds({ points, label }: Route, headRoom = 6) {
  const ys = points.map(({ y }) => y)
  ys.push(ys[0] - headRoom, ys.at(-1)! + headRoom)
  if (label) ys.push(label.y - 12, label.y + messageLine * ((label.lines?.length ?? 1) - 1) + 4)
  return { top: Math.min(...ys), bottom: Math.max(...ys) }
}

/** Associates each mark with its step and each note with the last message to leave on its path. */
export function playedMarks(view: View) {
  const steps = new Map<string, number>()
  const notes = new Map<string, string>()
  const order = new Map<string, number>()
  for (const [i, step] of view.story!.steps.entries()) {
    for (const { transfers, states } of step.timed) {
      for (const { key } of transfers) {
        steps.set(key, i)
        order.set(key, order.size)
      }
      for (const key of states ?? []) steps.set(key, i)
    }
  }
  function visit(items: SequenceItem[], previous?: string): string | undefined {
    for (const item of items) {
      if (item.type === 'message' && order.has(item.key)) previous = item.key
      if (item.type === 'note') {
        if (previous) notes.set(item.key, previous)
        steps.set(item.key, previous ? steps.get(previous)! : 0)
      }
      if (item.type === 'ground') previous = visit(item.items, previous)
      if (item.type !== 'block') continue
      const before = previous
      for (const branch of item.branches) {
        if (!branch.taken) continue
        const last = visit(branch.items, item.kind === 'par' ? before : previous)
        if (last && (!previous || order.get(last)! > order.get(previous)!)) previous = last
      }
    }
    return previous
  }
  visit(view.sequence!.items)
  return { steps, notes }
}

function checkRows(layout: Geometry, view: View, namesBottom: number, at: string) {
  const { rows, names, states, far = [] } = layout.sequence!
  const steps = names ? view.story?.steps ?? [] : []
  check(rows.length === steps.length, at)
  if (!rows.length) return
  for (const [i, { step, top, bottom }] of rows.entries())
    check(step === steps[i].id && namesBottom <= top && top < bottom && bottom <= layout.height, at)
  const indices = playedMarks(view).steps
  function contains(key: string, top: number, bottom: number) {
    const index = indices.get(key)
    if (index !== undefined) check(rows[index].top <= top && bottom <= rows[index].bottom, at)
  }
  for (const route of layout.routes) {
    const { top, bottom } = messageBounds(route)
    contains(route.key, top, bottom)
  }
  for (const { key, y, lines } of far) contains(key, y - 12, y + messageLine * (lines.length - 1) + 4)
  for (const { id, y, h } of states) contains(id, y, y + h)
}

/**
 * Checks one drawing of a sequence against its items.
 *
 * @throws {Invalid} When it leaves out, adds or misplaces something the items say.
 */
export function checkSequenceGeometry(layout: Geometry, view: View, found: Inventory, at: string) {
  const here = at + '.sequence'
  const { frames, grounds, notes, bars, states, repeat = 0 } = layout.sequence!
  checkLines(layout, view, found, here + '.lines')
  // Only the names in the first row repeat.
  const first = layout.boxes.filter((box) => !found.created.has(box.id))
  const namesBottom = Math.max(...first.map((box) => box.y + box.h))
  const names = namesBottom - Math.min(...first.map((box) => box.y))
  check(!repeat || (first.length && repeat + names <= layout.height), here + '.repeat')
  checkAreas(frames, found.branches.keys(), layout, here + '.frames')
  checkAreas(grounds, found.grounds, layout, here + '.grounds')
  checkAreas(notes, found.notes.keys(), layout, here + '.notes')
  checkAreas(bars, found.bars.keys(), layout, here + '.bars')
  checkBars(layout.sequence!, found, here + '.bars')
  checkAreas(states, found.states, layout, here + '.states')
  checkStates(layout.sequence!, view, here + '.states')
  for (const { id, x, y, w, h, level, heading } of frames) {
    const branch = found.branches.get(id)!
    check(level === branch.level && keepsBreaks(heading.lines, branch.text), here + '.frames')
    check(within(heading.x, x, w) && within(heading.y, y, h), here + '.frames')
  }
  for (const note of notes) check(keepsBreaks(note.lines, found.notes.get(note.id)!), here + '.notes')
  checkRows(layout, view, namesBottom, here + '.rows')
  checkFar(layout, view, here + '.far')
  checkEnds(layout, view, found, at)
}
