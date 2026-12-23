/** Measures the words at the ends of links and the text between them, and says where they stand on a link. */
import { endsOf, type Edge, type EndText, type Point, type Route } from '../contract.js'
import { reach } from '../outline.js'
import type { Area, MeasuredEdge, MeasuredView, TextSize } from './own-group.js'
import { labelWidth, sizeOf, sizeOfEnd, wrapLinkText } from './type.mjs'

/** From a part to the words beside a level link. */
export const wordInset = 6
/** From a level link up to a baseline above it, and down to one below it. */
export const [aboveLine, belowLine] = [12, 21]
/** The words at an upright link, from the link, and from the part above or below it. */
const upright = { x: 14, under: 17, over: 8 }
/** What a line of text covers above and below its baseline. */
export const [ascent, descent] = [12, 4]
/** Between text and anything it isn't about. */
export const textClear = 5
/** Half of what a mark takes across its link. */
export const halfMark = 7
/** How wide a line of words or of a link's text can be on a wide page. */
export const widestWords = 140
/** The arrow after a link's text, with its space. */
export const arrowRoom = 14
/** Two links with words on one side of a part. */
export const wordPitch = 38

type Side = 'from' | 'to'
const sides: Side[] = ['from', 'to']

/** Finds a width that keeps every word whole that isn't wider than `most`. */
export function wholeWords(edges: Edge[], usual: number, most: number): number {
  const widthsIn = (text: string | undefined, measure: (word: string) => number) =>
    text ? text.split(/\s+/u).map(measure) : []
  const widths = edges.flatMap(({ label, endWords }) => [
    ...widthsIn(label, labelWidth),
    ...[endWords?.from, endWords?.to].flatMap((text) => widthsIn(text, (word) => sizeOfEnd(word, Infinity).w)),
  ])
  return Math.max(usual, ...widths.filter((width) => width <= most))
}

/** Gives a link its words, wrapped to a width. */
export function wordsOf({ endWords }: Edge, width = widestWords): MeasuredEdge['words'] {
  const { from, to } = endWords ?? {}
  return { ...(from && { from: sizeOfEnd(from, width) }), ...(to && { to: sizeOfEnd(to, width) }) }
}

/** Which way a stretch reads, when that isn't down or to the right. */
export function readsAlong(a: Point, b: Point): Route['reads'] {
  if (b.x < a.x) return 'left'
  return b.y < a.y ? 'up' : undefined
}

/** Puts words beside the end of a link. `next` is where the link goes from there. */
export function wordsAt(end: Point, next: Point, { lines, rise }: TextSize, below = false): EndText {
  if (end.x === next.x) {
    const y = next.y > end.y ? end.y + upright.under : end.y - upright.over - rise
    return { x: end.x + upright.x, y, lines, anchor: 'start' }
  }
  const way = Math.sign(next.x - end.x)
  const y = below ? end.y + belowLine : end.y - aboveLine - rise
  return { x: end.x + way * wordInset, y, lines, anchor: way > 0 ? 'start' : 'end' }
}

/** The area that words at an end cover. */
const wordsArea = ({ x, y, anchor }: EndText, { w, rise }: TextSize): Area =>
  ({ x: anchor === 'start' ? x : x - w, y: y - ascent, w, h: ascent + descent + rise })

/** The area of the mark at the end of a link. */
function markArea(end: Point, next: Point, length: number): Area {
  const [dx, dy] = [Math.sign(next.x - end.x), Math.sign(next.y - end.y)]
  return {
    x: end.x + Math.min(0, dx * length) - (dy ? halfMark : 0),
    y: end.y + Math.min(0, dy * length) - (dx ? halfMark : 0),
    w: dx ? length : 2 * halfMark,
    h: dy ? length : 2 * halfMark,
  }
}

/** Adds the words to both ends of every link. */
export function addWords({ edges }: MeasuredView, routes: Route[]): void {
  for (const [i, { points }] of routes.entries()) {
    const { from, to } = edges[i].words ?? {}
    if (from || to) routes[i].ends = {
      ...(from && { from: wordsAt(points[0], points[1], from) }),
      ...(to && { to: wordsAt(points.at(-1)!, points.at(-2)!, to) }),
    }
  }
}

/** The words and marks at the ends of a link. */
export function endAreas(edge: MeasuredEdge, { points, ends }: Route) {
  const marks = endsOf(edge)
  return sides.flatMap((side) => {
    const [end, next] = side === 'from' ? [points[0], points[1]] : [points.at(-1)!, points.at(-2)!]
    const at = ends?.[side]
    return [
      ...(reach[marks[side]] ? [{ isMark: true, area: markArea(end, next, reach[marks[side]]) }] : []),
      ...(at ? [{ isMark: false, area: wordsArea(at, edge.words![side]!) }] : []),
    ]
  })
}

/** The text of a link, with room for its arrow when it reads up or to the left. */
export const linkText = ({ label }: Edge, reads: Route['reads'], lines = wrapLinkText(label, widestWords)): TextSize => {
  const text = sizeOf(lines)
  return reads ? { ...text, w: Math.max(text.w, labelWidth(lines.at(-1)!) + arrowRoom) } : text
}

/** Writes a link's text into the drawing, with the way it reads. */
export function writeLabel(route: Route, { x, y }: Point, { lines }: TextSize, reads: Route['reads']): void {
  route.label = { x, y, ...(lines.length > 1 && { lines }) }
  if (reads) route.reads = reads
}
