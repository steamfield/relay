/** Sizes the gaps between columns of tables for the words and links in them, and draws the links through them. */
import type { Edge, Point, Route } from '../contract.js'
import { aboveLine, belowLine, halfMark, textClear, wordInset } from './end-words.js'
import { squeeze, type Block, type Crossing } from './gap-lanes.js'
import { corners } from './marks.js'
import type { MeasuredEdge, TextSize } from './own-group.js'
import type { Joined } from './table-ports.js'

/** Between two columns with links, when the words don't need more. */
export const columnGap = 185
/** Between two columns without any. */
const bareGap = 60
/** Between the words at both ends of a link. */
const betweenWords = 16
/** From a link up to what passes over the words above it. */
const overWords = aboveLine + 12 + textClear
/** A side without words still needs room for a mark. */
const bareSide = 28

/** Between two upright stretches, and on a page that is too narrow. */
export const [lanePitch, tightPitch] = [12, 8]

/** The gap at the right of a column. After the last column it only has links within that one. */
export interface Gap {
  w: number
  /** From the start of the gap to each link's upright stretch. */
  lanes: Map<number, number>
}

/** Tells whether both ends of a link are in one column. */
export const isWithin = ({ run: { columns: [a, b] } }: Joined) => a === b

/** The parts of links that are in one gap. */
export function crossingsIn(gap: number, joined: Joined[]): Crossing[] {
  return joined.flatMap((link): Crossing[] => {
    const { run: { i, columns: [a, b] }, start, end, line } = link
    if (isWithin(link)) return a === gap ? [{ key: i, from: start.y, to: end.y, returns: true }] : []
    if (gap < a || gap >= b) return []
    return [{ key: i, from: gap === a ? start.y : line!, to: gap === b - 1 ? end.y : line! }]
  })
}

/** What the end of a link takes at the side of a table: its words, its mark, and any text that stands under it. */
function blocksAt(y: number, words?: TextSize, under?: TextSize): Block[] {
  return [
    { top: y - halfMark, bottom: y + halfMark, reach: bareSide },
    ...(words ? [{ top: y - overWords - words.rise, bottom: y, reach: words.w + 2 * wordInset }] : []),
    ...(under ? [{ top: y, bottom: y + belowLine + textClear * 2 + under.rise, reach: under.w + 2 * wordInset }] : []),
  ]
}

/** What stands at the left and at the right of one gap. */
export function blocksOf(gap: number, joined: Joined[], edges: MeasuredEdge[], under: Map<number, TextSize>) {
  const left: Block[] = []
  const right: Block[] = []
  /** What each link that is level all the way across the gap needs. */
  const level: number[] = []
  for (const link of joined) {
    const { run: { i, left: first, columns: [a, b] }, start, end } = link
    const { from, words } = edges[i]
    const [atStart, atEnd] = from === first ? [words?.from, words?.to] : [words?.to, words?.from]
    const starts = blocksAt(start.y, atStart, under.get(i))
    const ends = blocksAt(end.y, atEnd)
    if (a === gap) left.push(...starts)
    if (isWithin(link) && a === gap) left.push(...ends)
    if (!isWithin(link) && b === gap + 1) right.push(...ends)
    if (a === gap && b === gap + 1) level.push((atStart?.w ?? 0) + (atEnd?.w ?? 0) + 4 * wordInset + betweenWords)
  }
  return { left, right, level }
}

/** Keeps the whole side as wide as the widest thing in it. */
export const evenly = (blocks: Block[]): Block[] =>
  [{ top: -Infinity, bottom: Infinity, reach: Math.max(0, ...blocks.map(({ reach }) => reach)) }]

/**
 * Sizes one gap. Upright stretches keep to its middle, where no words are.
 *
 * @param isTight - On a page that is too narrow, a stretch can come nearer to others, and to a table where it
 * passes no words.
 */
export function gapBeside(
  column: number,
  joined: Joined[],
  edges: MeasuredEdge[],
  under: Map<number, TextSize>,
  { isLast, isTight }: { isLast: boolean; isTight: boolean },
): Gap {
  const crossings = crossingsIn(column, joined)
  if (!crossings.length) return { w: isLast ? 0 : bareGap, lanes: new Map() }
  const { left, right, level } = blocksOf(column, joined, edges, under)
  const { xs, w: least } = isTight
    ? squeeze(crossings, left, right, tightPitch)
    : squeeze(crossings, evenly(left), evenly(right), lanePitch)
  if (isLast) return { w: Math.max(least, ...left.map(({ reach }) => reach)), lanes: xs }
  const w = Math.max(least, ...level, isTight ? bareGap : columnGap)
  const spare = Math.floor((w - least) / 2)
  return { w, lanes: new Map([...xs].map(([key, x]) => [key, x + spare])) }
}

/** Where each column is. */
export interface ColumnPlace {
  x: number
  w: number
}

/** Draws a link from its first-named table, through the gaps on its way. */
export function routeThrough(
  { run, start, end, line }: Joined,
  edge: Edge,
  columns: ColumnPlace[],
  gaps: Gap[],
): Route {
  const [a, b] = run.columns
  const rightOf = (column: number) => columns[column].x + columns[column].w
  const points: Point[] = [{ x: rightOf(a), y: start.y }]
  let { y } = start
  for (let gap = a; gap < Math.max(b, a + 1); gap++) {
    const next = gap >= b - 1 ? end.y : line!
    const lane = gaps[gap].lanes.get(run.i)
    if (lane !== undefined) points.push({ x: rightOf(gap) + lane, y }, { x: rightOf(gap) + lane, y: next })
    y = next
  }
  points.push({ x: a === b ? rightOf(a) : columns[b].x, y: end.y })
  const bent = corners(points)
  return { key: edge.id, points: edge.from === run.left ? bent : bent.reverse(), label: null, distances: [] }
}
