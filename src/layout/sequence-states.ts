/** Reserves each change of state once and finds the rows a phone shows for each step. */
import type { Geometry, SequenceGeometry, SequenceItem, View } from '../contract.js'
import { messageLine } from '../outline.js'
import { stateWords } from '../sequence-words.js'
import { textWidth } from './measure.mjs'
import type { Rows } from './sequence-blocks.js'
import { phoneWidth } from './sequence-columns.js'
import { ownerText } from './type.mjs'

type StateItem = Extract<SequenceItem, { type: 'state' }>
type Span = { left: number; right: number }
const padding = 26 + 9
const margin = 20
/** Half an arrowhead, so a crop doesn't start partway through the message above it. */
const headRoom = 6
// The mock's mixed-weight labels use 82% of the bold font envelope for a single line of prose.
// Wrapped labels, capitals in a run and non-Latin scripts need the full measure.
const proseScale = 0.82

/**
 * Centers the label where possible. A displaced phone label names the participant.
 *
 * @throws {LayoutError} When a character cannot fit inside the label.
 */
export function stateSpan({ columns, view }: Rows, item: StateItem, span: Span) {
  const center = columns.x.get(item.part)!
  const left = span.left + 8
  const right = span.right - 8
  const room = Math.min(right - left, phoneWidth) - padding
  function measure(name?: string, minimum = 72) {
    const words = stateWords(item.state, item.detail, name)
    const lines = ownerText(words, room)
    const prose = lines.length === 1 && !/[^a-zA-Z\s\p{P}]|[A-Z]{2}/u.test(words)
    const size = textWidth(lines.join('\n')) * (prose ? proseScale : 1)
    const w = Math.min(right - left, Math.max(minimum, 2 * Math.ceil((padding + size) / 2)))
    const x = Math.max(left, Math.min(right - w, center - w / 2))
    return { x, w, lines }
  }
  const label = measure()
  if (!columns.names || label.x + label.w / 2 === center) return label
  return measure(view.nodes.find((node) => node.id === item.part)!.label, label.w)
}

/**
 * Stacks neighboring labels in their own rows, even if both start at the same arrival.
 *
 * @throws {LayoutError} When a character cannot fit inside the label.
 */
export function placeState(rows: Rows, item: StateItem, span: Span, consecutive: boolean) {
  const { x, w, lines } = stateSpan(rows, item, span)
  const y = rows.y + (consecutive ? 4 : 12)
  const h = 26 + messageLine * (lines.length - 1)
  rows.sequence.states.push({ id: item.key, x, y, w, h, lines })
  rows.y = y + h + 2
}

type Bounds = { top: number; bottom: number }

function include(area: Bounds, top: number, bottom: number) {
  area.top = Math.min(area.top, top)
  area.bottom = Math.max(area.bottom, bottom)
}

/** A block opens on its first played step and closes on its last, even across parallel branches. */
function includeFrames(items: SequenceItem[], marks: SequenceGeometry, steps: Map<string, number>, areas: Bounds[]) {
  const frames = new Map(marks.frames.map((frame) => [frame.id, frame]))
  const notes = new Map(marks.notes.map((note) => [note.id, note]))
  function visit(items: SequenceItem[], previous?: number): number[] {
    const indices: number[] = []
    for (const item of items) {
      const index = steps.get(item.key)
      if (index !== undefined) indices.push(index)
      if (item.type === 'message') previous = index
      if (item.type === 'note' && previous !== undefined) {
        const note = notes.get(item.key)!
        include(areas[previous], note.y, note.y + note.h)
      }
      if (item.type === 'ground') {
        const inside = visit(item.items, previous)
        indices.push(...inside)
        previous = inside.at(-1) ?? previous
      }
      if (item.type !== 'block') continue
      const inside = item.branches.flatMap((branch) => visit(branch.items))
      if (!inside.length) continue
      const first = frames.get(item.branches[0].key)!
      const last = frames.get(item.branches.at(-1)!.key)!
      include(areas[Math.min(...inside)], first.y, first.y)
      include(areas[Math.max(...inside)], last.y + last.h, last.y + last.h)
      indices.push(...inside)
    }
    return indices
  }
  visit(items)
}

/** Include the whole exchange, even when a new name or the far end hangs below the arrow. */
function includeMessages({ routes, boxes, sequence }: Geometry, indices: Map<string, number>, areas: Bounds[]) {
  const { lines, far = [] } = sequence!
  const names = new Map(boxes.map((box) => [box.id, box]))
  for (const { key, points, label } of routes) {
    const index = indices.get(key)
    if (index === undefined) continue
    const top = Math.min(points[0].y, label ? label.y - 12 : Infinity)
    const bottom = points.at(-1)!.y
    include(areas[index], top, bottom)
    for (const line of lines) {
      const name = names.get(line.part)!
      if (line.top === bottom && name.y > bottom) include(areas[index], name.y, name.y + name.h)
      if (line.ended && line.bottom === bottom)
        include(areas[index], bottom, line.ended.y + messageLine * (line.ended.lines.length - 1) + 4)
    }
  }
  for (const { key, y, lines } of far) {
    const index = indices.get(key)
    if (index !== undefined) include(areas[index], y, y + messageLine * (lines.length - 1) + 4)
  }
}

/** Crops the placed drawing to the marks of a step. A pause borrows its neighbor's rows. */
export function stepRows(view: View, geometry: Geometry, names: number) {
  const { sequence, height } = geometry
  const steps = view.story!.steps
  const indices = new Map<string, number>()
  const areas = steps.map(({ timed }, i) => {
    for (const phase of timed) {
      for (const transfer of phase.transfers) indices.set(transfer.key, i)
      for (const key of phase.states ?? []) indices.set(key, i)
    }
    return { top: Infinity, bottom: -Infinity }
  })
  includeMessages(geometry, indices, areas)
  for (const { id, y, h } of sequence!.states) {
    const index = indices.get(id)
    if (index !== undefined) include(areas[index], y, y + h)
  }
  includeFrames(view.sequence!.items, sequence!, indices, areas)
  const last = areas.findLast((area) => Number.isFinite(area.top))
  if (last) last.bottom = height
  let previous = areas.find((area) => Number.isFinite(area.top)) ?? { top: names, bottom: height }
  return steps.map(({ id }, i) => {
    if (Number.isFinite(areas[i].top)) previous = areas[i]
    const start = previous.top - margin
    const cut = geometry.routes.find(({ points }) => Math.abs(points.at(-1)!.y - start) < headRoom)
    const top = Math.max(names, cut ? cut.points.at(-1)!.y + headRoom : start)
    return { step: id, top, bottom: Math.min(height, previous.bottom + margin) }
  })
}
