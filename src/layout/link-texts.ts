/** Places the text of links clear of everything else, and checks the finished text of a drawing. */
import type { Edge, Geometry, Point, Route, View } from '../contract.js'
import {
  aboveLine, ascent, belowLine, descent, endAreas, linkText, readsAlong, textClear, writeLabel,
} from './end-words.js'
import { LayoutError } from './error.js'
import { piecesOf, type Area, type MeasuredEdge, type MeasuredView, type TextSize } from './own-group.js'
import { textArea } from './type.mjs'

/** An upright link shows at least this much of itself above and below its text. */
const shownBeside = 10
/** How far apart the places are that text is tried at. */
const stride = 8

/** Tells whether two areas are closer than a gap. */
export const near = (a: Area, b: Area, gap: number) =>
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
export interface Ink {
  /** Tables, headings and other texts. */
  areas: Area[]
  marks: Area[]
  lines: { key: string; piece: Area }[]
  /** The four sides of every group. */
  outlines: Area[]
}

/** Tells whether an area is inside another one. */
export const isWithin = (area: Area, around: Area) =>
  area.x >= around.x && area.y >= around.y &&
  area.x + area.w <= around.x + around.w && area.y + area.h <= around.y + around.h

/** Finds a free place for the text of one link, inside the group it stays in when it has one. */
export function placeLabel(route: Route, text: Parameters<typeof spots>[1], ink: Ink, around?: Area) {
  const own = piecesOf(route.points)
  const others = ink.lines.filter(({ key }) => key !== route.key).map(({ piece }) => piece)
  for (const spot of spots(route.points, text)) {
    const area = textArea(spot, spot.text)
    if (around && !isWithin(area, around)) continue
    if ([...ink.marks, ...ink.outlines].some((other) => near(area, other, 1))) continue
    if ([...ink.areas, ...others].some((other) => near(area, other, textClear))) continue
    if (own.some((piece, i) => i !== spot.i && near(area, piece, textClear))) continue
    return { spot, area }
  }
}

const sidesOf = ({ x, y, w, h }: Area): Area[] => [
  { x, y, w, h: 0 }, { x, y: y + h, w, h: 0 }, { x, y, w: 0, h }, { x: x + w, y, w: 0, h },
]
const linesOf = (routes: Route[]) =>
  routes.flatMap(({ key, points }) => piecesOf(points).map((piece) => ({ key, piece })))
/** What the headings of the groups cover. */
export const headingsOf = ({ groups }: Pick<Geometry, 'groups'>): Area[] =>
  groups.map(({ headingX, headingY, headingWidth }) => ({ x: headingX, y: headingY - 14, w: headingWidth, h: 19 }))

/** What the text of a link covers, once it's written. */
const labelArea = (edge: Edge, { label, reads }: Route): Area[] =>
  label ? [textArea(label, linkText(edge, reads, label.lines ?? [edge.label]))] : []

type Unfinished = Omit<Geometry, 'solves'>

/** Collects what is drawn so far, except the links that aren't finished yet. */
export function inkOf(edges: MeasuredEdge[], geometry: Unfinished, unfinished = new Set<string>()): Ink {
  const drawn = geometry.routes.flatMap((route, i) => (unfinished.has(route.key) ? [] : [{ route, edge: edges[i] }]))
  const ends = drawn.flatMap(({ route, edge }) => endAreas(edge, route))
  const areasOf = (marks: boolean) => ends.filter(({ isMark }) => isMark === marks).map(({ area }) => area)
  const labels = drawn.flatMap(({ route, edge }) => labelArea(edge, route))
  return {
    marks: areasOf(true),
    areas: [...geometry.boxes, ...headingsOf(geometry), ...areasOf(false), ...labels],
    lines: linesOf(drawn.map(({ route }) => route)),
    outlines: geometry.groups.flatMap(sidesOf),
  }
}

/**
 * Puts the text of each link in the middle of its longest stretch, or in the nearest free place. Text that is
 * already written stays.
 *
 * @returns The links whose text has no free place.
 */
export function addLabels({ edges, type }: MeasuredView, geometry: Unfinished): MeasuredEdge[] {
  const { routes } = geometry
  const ink = inkOf(edges, geometry)
  return edges.filter((edge, i) => {
    if (!edge.label || routes[i].label) return false
    const found = placeLabel(routes[i], (reads) => linkText(edge, type === 'er' ? reads : undefined), ink)
    if (!found) return true
    ink.areas.push(found.area)
    writeLabel(routes[i], found.spot, found.spot.text, type === 'er' ? found.spot.reads : undefined)
    return false
  })
}

/**
 * Places every remaining label on a drawing with no other room reserved for text.
 * @throws {LayoutError} When a label needs another arrangement.
 */
export function requireLabels(view: MeasuredView, geometry: Unfinished): void {
  const [missing] = addLabels(view, geometry)
  if (missing)
    throw new LayoutError(`The label on ${missing.id} has no clear space.`, 'Shorten the label or widen the diagram.', {
      link: missing.id,
    })
}

/** Moves everything into the page, and makes the drawing as large as it needs to be with its text. */
export function frame({ edges }: MeasuredView, geometry: Unfinished, margin: number): void {
  const { boxes, groups, routes } = geometry
  const areas = [
    ...boxes, ...groups,
    ...routes.flatMap(({ points }) => piecesOf(points)),
    ...routes.flatMap((route, i) => endAreas(edges[i], route).map(({ area }) => area)),
    ...routes.flatMap((route, i) => labelArea(edges[i], route)),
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
