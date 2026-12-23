/** What stands in a phone's column: how high each part gets for the links and text at its right, and where it goes. */
import type { Box, Part, Point } from '../contract.js'
import { underNote, type Stack } from './attached.js'
import type { Item } from './column-lanes.js'
import { barPitch, barReach, markSize } from './marks.js'
import { measureState } from './measure.mjs'
import type { GroupStyle } from './nesting.js'
import type { MeasuredEdge, MeasuredView } from './own-group.js'
import { regionGap } from './regions.js'

export const narrowestState = 124
export const widestState = 150
/** From a part to the edge of the drawing or to the outline around it. */
export const margin = 8
/** From a part to the text of a link that leaves it. */
export const textGap = 10
/** Between two links at the side of a part, and the least length of a link's first and last stretch. */
export const portPitch = 12
/** From a link up to the last baseline of its text, and from a line of text to a link above it. */
export const [textLift, textClear] = [9, 5]
/** Keeps links off the rounded corners of a state. */
export const corner = 14
/** From a part down to the text on the link to the next one, which leaves the same above it as below. */
const textDrop = 33
/** Between two parts, by what links them. Text needs 15 more for each further line. */
export const gaps = { none: 24, mark: 27, plain: 42, text: 58 }

const isBar = ({ mark }: Part) => mark === 'fork' || mark === 'join'
export const isDot = ({ mark }: Part) => mark === 'start' || mark === 'end'

export type Text = { lines: string[]; w: number; rise: number }
export const textOf = (edge: MeasuredEdge) => (edge.text || undefined) as Text | undefined

/** A link that doesn't run down the middle. */
export interface Lane {
  edge: MeasuredEdge
  /** The upper and the lower place in the column. */
  start: number
  end: number
  forward: boolean
  /** The innermost group around both ends. */
  scope: string | undefined
  /** The group its other end is on, when it comes from inside that group. It goes straight there. */
  own?: string
  /** Where its text goes: beside one of its ends, or on the lane when both are too small for that. */
  textAt?: 'from' | 'to' | 'lane'
  /** Only a link between ER tables can have a reading arrow. */
  reads?: 'left' | 'up'
  x: number
}

/** One end of a lane, at the right of a part or a group. */
export interface End {
  lane: Lane
  side: 'from' | 'to'
  /** Its lane goes up from here. */
  up: boolean
  text?: Text
  /** From the top of the part, once it's placed. */
  offset: number
  /** Between tables, what the texts at this end take up around its link. */
  room?: { above: number; below: number; w: number }
  /** On a bar, how far right of the middle of the column the link meets it. */
  exit?: number
}

/** What stands in the column, with the ends of the lanes at its right. */
export interface Row {
  item: Item
  ends: End[]
  box?: Box
  /** Room for text and links above and below the box itself. */
  above: number
  below: number
  /** The notes of a state, from the top of its box, or those of a composite state, from the top of its outline. */
  notes?: Box[]
}

/** A state beside a choice, instead of in the column. */
export interface Beside {
  choice: Part
  state: Part
  enters: MeasuredEdge
  leaves?: MeasuredEdge
}

/** The ends at one place from the top down, so that the lanes that leave there don't cross each other. */
export function endsAt(place: number, lanes: Lane[], besides: Beside[]): End[] {
  const leaves = new Set(besides.map((beside) => beside.leaves))
  const end = (lane: Lane, side: 'from' | 'to', up: boolean): End =>
    ({ lane, side, up, offset: 0, ...(lane.textAt === side && { text: textOf(lane.edge) }) })
  const size = (lane: Lane) => lane.end - lane.start
  const inward = lanes.toSorted((a, b) => size(a) - size(b))
  const ups = inward.filter((lane) => lane.end === place && lane.start !== place)
    .map((lane) => end(lane, lane.forward ? 'to' : 'from', true))
  const downs = inward.filter((lane) => lane.start === place && lane.end !== place)
    .map((lane) => end(lane, lane.forward ? 'from' : 'to', false))
  const here = inward.filter((lane) => lane.start === place && lane.end === place).flatMap((lane) =>
    lane.own ? [end(lane, lane.own === lane.edge.to ? 'from' : 'to', false)] : [end(lane, 'from', false), end(lane, 'to', true)])
  // What leaves a state beside a choice starts there, not in the column.
  return [...ups, ...here, ...downs.toReversed()].filter(({ lane, side }) => side === 'to' || !leaves.has(lane.edge))
}

/** Spaces the ends out from the first one, with room for the text above each link. */
function stackEnds(ends: End[]) {
  let last = 0
  for (const [i, end] of ends.entries()) {
    if (i) last += end.text ? portPitch + textLift + textClear + end.text.rise : portPitch
    end.offset = last
  }
  const [first] = ends
  return { last, lead: first?.text ? portPitch + textLift + first.text.rise : 0 }
}

/** Moves every end by the same distance. */
const shift = (ends: End[], by: number) => ends.forEach((end) => (end.offset += by))

function stateRow(item: Item, box: Box, ends: End[]): Row {
  const { last, lead } = stackEnds(ends)
  const top = Math.max(corner, lead)
  const h = ends.length ? Math.max(box.h, top + last + corner) : box.h
  shift(ends, Math.min(Math.max(Math.round((h - last) / 2), top), h - corner - last))
  const titleY = box.titleY + Math.floor((h - box.h) / 2)
  return { item, ends, box: { ...box, h, titleY }, above: 0, below: 0 }
}

/** The end that leaves a choice straight from its tip. */
export const middleOf = (ends: End[]) => Math.floor((ends.length - 1) / 2)

function choiceRow(item: Item, box: Box, ends: End[]): Row {
  if (!ends.length) return { item, ends, box, above: 0, below: 0 }
  const { last, lead } = stackEnds(ends)
  shift(ends, box.h / 2 - ends[middleOf(ends)].offset)
  const above = Math.max(0, Math.max(lead, textClear) - ends[0].offset)
  return { item, ends, box, above, below: Math.max(0, ends[0].offset + last + textClear - box.h) }
}

/** The second link at a dot takes the free one of its top and bottom. More than that run together at its right. */
function dotRow(item: Item, box: Box, ends: End[], free: { top: boolean; bottom: boolean }): Row {
  shift(ends, box.h / 2)
  const row = { item, ends, box, above: 0, below: 0 }
  if (ends.length !== 2 || !(free.top || free.bottom)) return row
  const reach = portPitch + 2
  if (free.bottom) ends[1].offset = box.h + reach
  else ends[0].offset = -reach
  return { ...row, [free.bottom ? 'below' : 'above']: reach }
}

/** Links leave a bar downward or upward, and turn to their lanes one after the other, the outermost first. */
function barRow(item: Item, box: Box, ends: End[], free: { top: boolean; bottom: boolean }): Row {
  const ups = ends.filter(({ up }) => up)
  const downs = ends.filter(({ up }) => !up)
  const turn = portPitch + 2
  const upper = stackEnds(ups)
  shift(ups, -turn - upper.last)
  const lower = stackEnds(downs)
  shift(downs, box.h + Math.max(turn, lower.lead + textClear))
  for (const [i, end] of ups.entries()) end.exit = barPitch * (i + Number(!free.top))
  for (const [i, end] of downs.toReversed().entries()) end.exit = barPitch * (i + Number(!free.bottom))
  const last = Math.max(0, ...ends.map(({ exit }) => exit!))
  const above = ups.length ? turn + upper.last + Math.max(upper.lead, textClear) : 0
  const below = downs.length ? downs.at(-1)!.offset - box.h + textClear : 0
  return { item, ends, box: { ...box, w: 2 * barReach + last }, above, below }
}

/** Links that end on a group meet the band above or below what it holds. */
function bandRow(item: Item, ends: End[], style: GroupStyle): Row {
  const { last, lead } = stackEnds(ends)
  const top = Math.max(portPitch, lead)
  shift(ends, top)
  const least = item.type === 'open' ? style.top : style.side
  return { item, ends, above: 0, below: ends.length ? Math.max(least, top + last + portPitch) : least }
}

/** Makes room for the notes of a state. They are placed from the top of its box, and from the left of the drawing. */
export function withNotes(row: Row, notes: Box[]): Row {
  const above = Math.max(row.above, ...notes.map(({ y }) => -y))
  const below = Math.max(row.below, ...notes.map(({ y, h }) => y + h - row.box!.h))
  return { ...row, above, below, notes }
}

/** Makes room for the notes of a composite state under its heading. */
export function withNotesInside(row: Row, { boxes, h }: Stack): Row {
  const notes = boxes.map((box) => ({ ...box, y: row.below + box.y }))
  return { ...row, below: row.below + h + underNote, notes }
}

/** Measures what stands at one place, as tall as the links at its right need. */
export function rowAt(
  item: Item,
  ends: End[],
  view: MeasuredView,
  w: number,
  direct: MeasuredEdge[],
  style: GroupStyle,
): Row {
  if (item.type !== 'part') return bandRow(item, ends, style)
  const { node } = item
  if (!node.mark) return stateRow(item, stateBox(node, view, w), ends)
  const box = markBox(node)
  if (node.mark === 'choice') return choiceRow(item, box, ends)
  const free = { top: !direct.some(({ to }) => to === node.id), bottom: !direct.some(({ from }) => from === node.id) }
  if (isDot(node)) return dotRow(item, box, ends, free)
  return barRow(item, box, ends, free)
}

export const stateBox = (node: Part, view: MeasuredView, w: number): Box => {
  const nodes = new Map(view.nodes.map((other) => [other.id, other]))
  return { ...measureState(node, nodes, w, !!view.story), x: 0, y: 0 }
}

function markBox({ id, mark }: Part): Box {
  const size = markSize(mark!, 1, false)
  return { id, x: 0, y: 0, ...size, titleY: 0, lines: [], subtitle: [], detailY: size.h, details: [], rows: [] }
}

/** The room between two places, by the link that runs down there. */
function gapFor(link: MeasuredEdge | undefined, touchesMark: boolean) {
  if (link?.text) return gaps.text + link.text.rise
  if (touchesMark) return gaps.mark
  return link ? gaps.plain : gaps.none
}

/** The column's parts and where everything is from top to bottom. */
export interface Placed {
  rows: Row[]
  tops: number[]
  boxes: Map<string, Box>
  /** The top and bottom of every group. */
  extents: Map<string, { top: number; bottom: number }>
  /** The middle of the text on each link that runs down. */
  labels: Map<string, Point>
  height: number
}

/** Where the parts of a column stand, and how far apart. */
export interface Spacing {
  /** Above the first part and under the last. */
  edge: number
  leftOf(row: Row): number
  gap(link: MeasuredEdge | undefined, touchesMark: boolean): number
  /** From a part down to the first baseline of the text on the link to the next one. */
  drop(link: MeasuredEdge): number
}

const stateSpacing = (middle: number): Spacing => ({
  edge: margin,
  // A bar starts left of the column's middle, and grows to the right with its links.
  leftOf: ({ item, box }) => middle - (item.type === 'part' && isBar(item.node) ? barReach : box!.w / 2),
  gap: gapFor,
  drop: () => textDrop,
})

/** Places the rows from the top down. Links that end at a row decide how high it is, and how far the next one is. */
export function placeRows(
  rows: Row[],
  middle: number,
  direct: Map<number, MeasuredEdge>,
  spacing = stateSpacing(middle),
): Placed {
  const placed: Placed = { rows, tops: [], boxes: new Map(), extents: new Map(), labels: new Map(), height: 0 }
  let y = spacing.edge
  let parts = 0
  for (const [i, { item, box, above, below }] of rows.entries()) {
    y += above
    placed.tops[i] = y
    if (item.type === 'open') placed.extents.set(item.group.id, { top: y, bottom: y })
    if (box) {
      parts++
      placed.boxes.set(box.id, { ...box, x: spacing.leftOf(rows[i]), y })
    }
    y += (box?.h ?? 0) + below
    if (item.type === 'close') placed.extents.get(item.group.id)!.bottom = y
    const next = rows[i + 1]
    if (item.type === 'open' || !next || next.item.type === 'close') continue
    const link = direct.get(parts)
    const isMark = ({ item }: Row) => item.type === 'part' && !!item.node.mark
    const isRegion = ({ item }: Row) => item.type !== 'part' && !!item.group.region
    const gap = isRegion(rows[i]) && isRegion(next) ? regionGap : spacing.gap(link, isMark(rows[i]) || isMark(next))
    if (link?.text) placed.labels.set(link.id, { x: middle, y: y + spacing.drop(link) })
    y += gap
  }
  placed.height = y + spacing.edge
  return placed
}
