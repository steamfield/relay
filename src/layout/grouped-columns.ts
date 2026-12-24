/** Stands linked groups of tables side by side, each in a column of its own. */
import type { Box, Group, View } from '../contract.js'
import { placeHeading, type TitledGroup } from './headings.js'
import { groupStyle } from './nesting.js'
import type { MeasuredEdge, MeasuredView, TextSize } from './own-group.js'
import { linkText, textClear, wordInset } from './end-words.js'
import { squeeze } from './gap-lanes.js'
import { blocksOf, crossingsIn, evenly, isWithin, lanePitch, type ColumnPlace, type Gap } from './table-gaps.js'
import type { Joined } from './table-ports.js'
import { mostColumns, type Slab } from './three-columns.js'

/** The least room between two outlines, where the links from one group to the other are. */
const betweenOutlines = 60

/** Outlines that start or end this close to each other are level there. */
const evenWithin = 50

/** Every order of a few things. */
function ordersOf<T>(items: T[]): T[][] {
  if (items.length < 2) return [items]
  return items.flatMap((first, i) => ordersOf(items.toSpliced(i, 1)).map((rest) => [first, ...rest]))
}

/**
 * Gives every group a column, and the tables outside groups one together. Most links then go to the right.
 *
 * @returns Nothing when no link joins two of the columns, when there are too many, or when a link would have to
 * pass through a group it has nothing to do with.
 */
export function byGroup({ nodes, groups, edges, direction }: View, slabs: Slab[]): Slab[][] | undefined {
  const isPlain = groups.every(({ parent }) => parent === undefined) && nodes.every(({ shape }) => shape === 'square')
  const tables = new Set(nodes.map(({ id }) => id))
  if (!isPlain || edges.some(({ from, to }) => !tables.has(from) || !tables.has(to))) return
  const grouped = new Set(groups.flatMap((group) => group.nodes))
  const members = [...groups.map((group) => group.nodes), nodes.map(({ id }) => id).filter((id) => !grouped.has(id))]
  const columns = members.filter((ids) => ids.length).map((ids) => slabs.filter(({ id }) => ids.includes(id)))
  if (columns.length < 2 || columns.length > mostColumns) return
  const ways = ordersOf(columns).flatMap((order) => {
    const columnOf = new Map(order.flatMap((column, i) => column.map(({ id }) => [id, i] as const)))
    const steps = edges.map(({ from, to }) => columnOf.get(to)! - columnOf.get(from)!)
    if (!steps.some(Boolean) || steps.some((step) => Math.abs(step) > 1)) return []
    const ahead = steps.reduce((sum, step) => sum + step, 0)
    return [{ order, ahead: direction === 'RL' ? -ahead : ahead }]
  })
  return ways.toSorted((a, b) => b.ahead - a.ahead)[0]?.order
}

/** A gap with the outlines of the groups on both sides in it. */
export interface FramedGap extends Gap {
  /** From the column on the left to its outline. */
  after: number
  /** From the outline of the column on the right to that column. */
  before: number
}

/**
 * Sizes the gap at the right of a group's column. Links inside the group run inside its outline, and the ones to
 * the next group between the two outlines. No words stand on an outline.
 *
 * @param side - The least room between a table and the outline around it.
 */
export function framedGap(
  column: number,
  joined: Joined[],
  edges: MeasuredEdge[],
  under: Map<number, TextSize>,
  side: number,
  isLast: boolean,
): FramedGap {
  const { left, right } = blocksOf(column, joined, edges, under)
  const crossings = crossingsIn(column, joined)
  const halfText = (i: number) => (edges[i].label && !under.has(i) ? linkText(edges[i], undefined).w / 2 + textClear : 0)
  const inside = crossings.filter(({ returns }) => returns)
  const beside = inside.map(({ key }) => ({ top: 0, bottom: 0, reach: halfText(key) }))
  const own = squeeze(inside, evenly([...left, ...beside]), [], lanePitch)
  const after = Math.ceil(Math.max(side, own.w, ...evenly(left).map(({ reach }) => reach),
    ...inside.map(({ key }) => own.xs.get(key)! + halfText(key) + textClear)))
  if (isLast) return { w: after, lanes: own.xs, after, before: 0 }
  const passing = squeeze(crossings.filter(({ returns }) => !returns), [], [], lanePitch)
  const texts = joined.filter((link) => !isWithin(link) && link.run.columns[0] === column)
    .map(({ run: { i } }) => 2 * halfText(i) + 2 * wordInset)
  const between = Math.ceil(Math.max(betweenOutlines, passing.w, ...texts))
  const spare = Math.floor((between - passing.w) / 2)
  const before = Math.ceil(Math.max(side, ...evenly(right).map(({ reach }) => reach)))
  const lanes = new Map([...own.xs, ...[...passing.xs].map(([key, x]) => [key, after + spare + x] as const)])
  return { w: after + between + before, lanes, after, before }
}

/** Draws the outline of every group around its column, with its heading. */
export function outlinesOf(
  view: MeasuredView,
  boxes: Box[],
  places: ColumnPlace[],
  gaps: FramedGap[],
): TitledGroup[] {
  const style = groupStyle(view, false)
  const outlines = view.groups.map((group: Group) => {
    const own = boxes.filter(({ id }) => group.nodes.includes(id))
    const column = places.findIndex(({ x, w }) => own[0].x >= x && own[0].x < x + w)
    const x = places[column].x - (gaps[column - 1]?.before ?? style.side)
    const y = Math.min(...own.map((box) => box.y)) - style.top
    const w = places[column].x + places[column].w + gaps[column].after - x
    return { x, y, w, bottom: Math.max(...own.map((box) => box.y + box.h)) + style.side }
  })
  const top = Math.min(...outlines.map(({ y }) => y))
  const bottom = Math.max(...outlines.map((outline) => outline.bottom))
  return outlines.map(({ x, w, ...own }, i) => {
    const y = own.y - top <= evenWithin ? top : own.y
    const h = (bottom - own.bottom <= evenWithin ? bottom : own.bottom) - y
    return placeHeading(view.groups[i], { x, y, w, h }, [], style)
  })
}
