/** Places the words at the ends of links and the text between them, clear of everything else. */
import { endsOf, type Edge, type EndText, type Geometry, type Point, type Route, type View } from '../contract.js'
import { reach } from '../outline.js'
import { LayoutError } from './error.js'
import { piecesOf, type Area, type MeasuredEdge, type MeasuredView, type TextSize } from './own-group.js'
import { labelWidth, sizeOf, sizeOfEnd, textArea, wrapLinkText } from './type.mjs'

/** From a part to the words beside a level link. */
export const wordInset = 6
/** From a level link up to a baseline above it, and down to one below it. */
export const [aboveLine, belowLine] = [12, 21]
/** The words at an upright link, from the link, and from the part above or below it. */
const upright = { x: 14, under: 17, over: 8 }
/** What a line of text covers above and below its baseline. */
const [ascent, descent] = [12, 4]
/** Between text and anything it isn't about. */
export const textClear = 5
/** Half of what a mark takes across its link. */
export const halfMark = 7
/** How wide a line of words or of a link's text can be on a wide page. */
const widestWords = 140
/** The arrow after a link's text, with its space. */
export const arrowRoom = 14
/** Two links with words on one side of a part. */
export const wordPitch = 38
/** An upright link shows at least this much of itself above and below its text. */
const shownBeside = 10
/** How far apart the places are that text is tried at. */
const stride = 8

type Side = 'from' | 'to'
const sides: Side[] = ['from', 'to']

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

const near = (a: Area, b: Area, gap: number) =>
  a.x < b.x + b.w + gap && a.x + a.w + gap > b.x && a.y < b.y + b.h + gap && a.y + a.h + gap > b.y

/** The middle first, then places further and further from it. */
function placesAlong(middle: number, half: number): number[] {
  const places = []
  for (let away = stride; away < half; away += stride) places.push(middle - away, middle + away)
  return places
}

/** Where the text of a link can go, the best place first, with the way it reads there. */
function* spots(points: Point[], text: (reads: Route['reads']) => TextSize) {
  const stretches = points.slice(1).map((b, i) => {
    const a = points[i]
    const isLevel = a.y === b.y
    const [start, end] = isLevel ? [a.x, b.x] : [a.y, b.y]
    const reads = readsAlong(a, b)
    return { a, i, isLevel, reads, length: Math.abs(end - start), middle: (start + end) / 2, text: text(reads) }
  }).sort((a, b) => b.length - a.length)
  type Stretch = (typeof stretches)[number]
  function* at({ a, i, isLevel, reads, length, text }: Stretch, along: number, away: number) {
    const { rise } = text
    if (isLevel) {
      yield { i, reads, text, x: along, y: a.y - aboveLine - rise }
      yield { i, reads, text, x: along, y: a.y + belowLine }
    } else if (length / 2 - away >= (ascent + descent + rise) / 2 + shownBeside)
      yield { i, reads, text, x: a.x, y: along - rise / 2 + descent }
  }
  for (const stretch of stretches) yield* at(stretch, stretch.middle, 0)
  for (const stretch of stretches)
    for (const along of placesAlong(stretch.middle, stretch.length / 2))
      yield* at(stretch, along, Math.abs(along - stretch.middle))
}

/** What keeps text away: everything that a link isn't about. */
interface Ink {
  areas: Area[]
  marks: Area[]
  lines: { key: string; piece: Area }[]
}

/** A free place for the text of one link. */
function placeLabel(route: Route, text: Parameters<typeof spots>[1], ink: Ink) {
  const own = piecesOf(route.points)
  const others = ink.lines.filter(({ key }) => key !== route.key).map(({ piece }) => piece)
  for (const spot of spots(route.points, text)) {
    const area = textArea(spot, spot.text)
    if (ink.marks.some((mark) => near(area, mark, 1))) continue
    if ([...ink.areas, ...others].some((other) => near(area, other, textClear))) continue
    if (own.some((piece, i) => i !== spot.i && near(area, piece, textClear))) continue
    return { spot, area }
  }
}

const linesOf = (routes: Route[]) =>
  routes.flatMap(({ key, points }) => piecesOf(points).map((piece) => ({ key, piece })))
const headingsOf = ({ groups }: Pick<Geometry, 'groups'>): Area[] =>
  groups.map(({ headingX, headingY, headingWidth }) => ({ x: headingX, y: headingY - 14, w: headingWidth, h: 19 }))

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
function endAreas(edge: MeasuredEdge, { points, ends }: Route) {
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

/** What the text of a link covers, once it's written. */
const labelArea = (edge: Edge, { label, reads }: Route): Area[] =>
  label ? [textArea(label, linkText(edge, reads, label.lines ?? [edge.label]))] : []

type Unfinished = Omit<Geometry, 'solves'>

/**
 * Puts the text of each link in the middle of its longest stretch, or in the nearest free place. Text that is
 * already written stays.
 *
 * @returns The links whose text has no free place.
 */
export function addLabels({ edges }: MeasuredView, geometry: Unfinished): MeasuredEdge[] {
  const { boxes, routes } = geometry
  const ends = routes.flatMap((route, i) => endAreas(edges[i], route))
  const areasOf = (marks: boolean) => ends.filter(({ isMark }) => isMark === marks).map(({ area }) => area)
  const ink: Ink = {
    marks: areasOf(true),
    areas: [
      ...boxes, ...headingsOf(geometry), ...areasOf(false),
      ...routes.flatMap((route, i) => labelArea(edges[i], route)),
    ],
    lines: linesOf(routes),
  }
  return edges.filter((edge, i) => {
    if (!edge.label || routes[i].label) return false
    const found = placeLabel(routes[i], (reads) => linkText(edge, reads), ink)
    if (!found) return true
    ink.areas.push(found.area)
    writeLabel(routes[i], found.spot, found.spot.text, found.spot.reads)
    return false
  })
}

/** Moves everything into the page, and makes the drawing as large as it needs to be with its text. */
export function frame({ edges }: MeasuredView, geometry: Unfinished, margin: number): void {
  const { boxes, groups, routes } = geometry
  const areas = [
    ...boxes, ...groups,
    ...routes.flatMap(({ points }) => piecesOf(points)),
    ...routes.flatMap((route, i) => [...endAreas(edges[i], route).map(({ area }) => area), ...labelArea(edges[i], route)]),
  ]
  // The areas of boxes move with them, so the size comes first.
  const right = Math.max(...areas.map(({ x, w }) => x + w))
  const bottom = Math.max(...areas.map(({ y, h }) => y + h))
  const dx = margin - Math.floor(Math.min(...areas.map(({ x }) => x)))
  const dy = margin - Math.floor(Math.min(...areas.map(({ y }) => y)))
  const points = routes.flatMap((route) =>
    [...route.points, ...Object.values(route.ends ?? {}), ...(route.label ? [route.label] : [])])
  for (const place of [...boxes, ...groups, ...points]) {
    place.x += dx
    place.y += dy
  }
  for (const group of groups) {
    group.headingX += dx
    group.headingY += dy
  }
  geometry.width = Math.ceil(right) + dx + margin
  geometry.height = Math.ceil(bottom) + dy + margin
}

/**
 * Checks what the words at the ends need beyond every other link: that nothing touches them or the marks.
 *
 * @throws {LayoutError} When words or a mark touch something.
 */
export function verifyWords(view: View, geometry: Geometry): void {
  const { edges } = view as MeasuredView
  const { boxes, routes, width, height } = geometry
  const solid = [...boxes, ...headingsOf(geometry)]
  const lines = linesOf(routes)
  const placed: { key: string; area: Area; isMark: boolean }[] = []
  for (const [i, route] of routes.entries()) {
    const { key } = route
    for (const { area, isMark } of endAreas(edges[i], route)) {
      const isOutside = area.x < 0 || area.y < 0 || area.x + area.w > width || area.y + area.h > height
      const touches = isOutside ||
        solid.some((other) => near(area, other, 0)) ||
        lines.some((line) => !(isMark && line.key === key) && near(area, line.piece, 1)) ||
        placed.some((other) => !(isMark && other.isMark && other.key === key) && near(area, other.area, 0))
      if (touches)
        throw new LayoutError(`The words at the ends of ${key} have no clear space.`, 'Widen the diagram or link fewer parts.', {
          link: key,
        })
      placed.push({ key, area, isMark })
    }
  }
}
