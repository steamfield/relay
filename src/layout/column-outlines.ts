/** Fits a column between its lanes, and draws the outlines of groups in groups around both. */
import type { Group, View } from '../contract.js'
import { groupsAround } from '../groups.js'
import { circular } from '../outline.js'
import type { Item, Places, Reach, Span } from './column-lanes.js'
import { LayoutError } from './error.js'
import { minimumWidth } from './measure.mjs'
import { headingWidth, type GroupStyle } from './nesting.js'
import type { Area, MeasuredEdge } from './own-group.js'
import { wordWidth } from './type.mjs'

/** A drawing that is only placed from left to right. */
export interface Columns {
  /** The parts. */
  x: number
  w: number
  /** The left and right edges of the outermost groups. */
  left: number
  right: number
}

/** From the edge of the drawing to the outermost group. */
const edgeOf = { phone: 6, wide: 12 }
/** A column narrower than this is composed like a phone. */
export const narrowestArticle = 500
const widestPart = 312
/** The least from the edge of the drawing to a lane. */
const laneMargin = 6
/** Keeps a link off the corners of a part or a group. */
export const cornerRoom = 16
/** Between a group's outline and a lane that runs beside it. */
export const outlineRoom = 10

/**
 * How far the outermost outline has to be from the parts: each lane comes down on the group it ends on, and
 * stays in the group that holds both of its ends.
 *
 * @param loose - Let lanes leave the group that holds both ends, when there is no room for them in it.
 */
export function reachToOutlines(side: Span[], items: Item[], groups: Group[], style: GroupStyle, loose?: boolean) {
  const reaches = side.flatMap(({ edge, start, end, offset }) => {
    const ends = [items[start], items[end]].flatMap((item) => (item.type === 'part' ? [] : [item.group.id]))
    const landing = ends.map((id) => offset + outlineRoom + style.side * groupsAround(groups, id).length)
    const around = groupsAround(groups, edge.to)
    const shared = groupsAround(groups, edge.from).filter((id) => around.includes(id)).length
    return loose || !shared ? landing : [...landing, offset + laneMargin + style.side * (shared - 1)]
  })
  return Math.max(0, ...reaches)
}

/**
 * The room on each side for links between a group and something inside it. Text goes on the right.
 *
 * @param spread - A part has so many of them that the left needs room for text too.
 */
export function ownRoom(own: MeasuredEdge[], spread: boolean) {
  if (!own.length) return [0, 0]
  const text = Math.max(cornerRoom, ...own.map(({ text }) => (text ? text.w + 36 : 0)))
  return [spread ? text : cornerRoom, text]
}

/** Fits the parts between the lanes and inside the outlines of the deepest group. */
export function columnsFor(
  view: View,
  width: number,
  style: GroupStyle,
  depths: number[],
  reaches: Reach[],
  outlined: number[],
  rooms: number[],
  split: boolean,
): Columns {
  const narrow = width < narrowestArticle
  // Whole levels keep every outline between two lanes, instead of on one.
  const levels = (room: number) => style.side * Math.ceil(room / style.side)
  const edge = narrow ? edgeOf.phone : edgeOf.wide
  const inside = outlined.map((reach) => levels(Math.max(style.side * (Math.max(...depths) + 1), reach)))
  const [left, right] = reaches.map(({ lanes, text }, i) =>
    edge + levels(Math.max(text && text + laneMargin - edge, inside[i], rooms[i] && inside[i] + lanes + rooms[i])))
  const room = width - left - right
  const w = room - levels(Math.max(0, room - widestPart))
  // A circle can be narrower than other parts, and its text has its own way of fitting.
  const word = Math.max(0, ...view.nodes.filter(({ shape }) => !circular(shape)).map((node) => wordWidth(node)))
  if (w < (split ? minimumWidth : Math.min(widestPart, Math.max(minimumWidth, word))))
    throw new LayoutError(
      'The links leave no room for the parts.',
      'Widen the diagram or reduce the number of links.',
    )
  // In the middle when there is room, to the nearest level.
  const middle = left + style.side * Math.floor(((width - w) / 2 - left) / style.side)
  const x = Math.max(left, Math.min(middle, width - right - w))
  if (narrow) return { x, w, left: edge, right: width - edge }
  const [before, after] = reaches.map(({ text }, i) => levels(Math.max(inside[i], text + style.side)))
  const frame = { left: x - before, right: x + w + after }
  const headings = view.groups.map((group, i) => headingWidth(group, style) + 24 + 2 * style.side * depths[i])
  const missing = Math.max(0, Math.max(...headings) - (frame.right - frame.left))
  return {
    x,
    w,
    left: Math.max(edge, Math.floor(frame.left - missing / 2)),
    right: Math.min(width - edge, Math.ceil(frame.right + missing / 2)),
  }
}

/**
 * Chooses the left and right of every group. A group makes room for the lanes of links that pass it, unless the
 * lanes of its own links are in between.
 */
export function outlinesOf(
  view: View,
  places: Places,
  sides: [Span[], Span[]],
  at: number[],
  columns: Columns,
  depths: number[],
  style: GroupStyle,
): Map<string, Area & { id: string }> {
  const outlines = new Map<string, Area & { id: string }>()
  const levelsIn = (group: Group): number =>
    1 + Math.max(0, ...view.groups.filter(({ parent }) => parent === group.id).map(levelsIn))
  /** How far an edge moves toward the parts. */
  function inward(side: Span[], group: Group, room: number) {
    const { top, bottom } = places.get(group.id)!
    const near = side.filter(({ start, end }) => start <= bottom && end >= top)
    const passes = ({ start, end }: Span) => start < top && end > bottom
    const offsets = (spans: Span[]) => spans.map(({ offset }) => offset)
    const wanted = Math.min(...offsets(near.filter(passes))) - outlineRoom
    const own = Math.max(0, ...offsets(near.filter((span) => !passes(span)))) + outlineRoom
    const least = Math.max(style.side * levelsIn(group), own)
    return wanted < room && wanted >= least ? wanted : room
  }
  const byDepth = view.groups.map((group, i) => ({ group, depth: depths[i] })).sort((a, b) => a.depth - b.depth)
  for (const { group } of byDepth) {
    const around = group.parent === undefined ? undefined : outlines.get(group.parent)!
    const left = around ? around.x + style.side : columns.left
    const right = around ? around.x + around.w - style.side : columns.right
    const end = columns.x + columns.w
    let edges = [columns.x - inward(sides[0], group, columns.x - left), end + inward(sides[1], group, right - end)]
    if (edges[1] - edges[0] < headingWidth(group, style) + 24) edges = [left, right]
    const { top, bottom } = places.get(group.id)!
    outlines.set(group.id, { id: group.id, x: edges[0], y: at[top], w: edges[1] - edges[0], h: at[bottom] - at[top] })
  }
  return outlines
}
