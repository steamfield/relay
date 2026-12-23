/** Draws the links between a group and what is inside it, straight to a side of the group where their text fits. */
import { endsOf, type Edge, type Geometry, type Point, type Route } from '../contract.js'
import { reach } from '../outline.js'
import { endAreas, halfMark, linkText, textClear, wordsAt, writeLabel } from './end-words.js'
import { LayoutError } from './error.js'
import { inkOf, near, placeLabel, type Ink } from './link-texts.js'
import { ownGroup } from './nesting.js'
import { piecesOf, type Area, type MeasuredEdge, type MeasuredView } from './own-group.js'

type Outline = Area & { id: string }

/** From a link to a table or a heading that it passes, and to another link beside it. */
const [besideObstacle, besideLink] = [8, 12]
/** From a link to the corner of what it starts at. */
const corner = 2 * halfMark
/** How far apart the places are that a link is tried at. */
const stride = 4
/** The words at the two ends of a level link can both be above it, both below, or one of each. */
const heights = [[false, false], [true, true], [false, true], [true, false]]

/** The places on a side of this length, from the middle outward. */
function placesOn(length: number): number[] {
  const middle = Math.round(length / 2)
  const places = [middle]
  for (let away = stride; middle - away >= corner; away += stride) places.push(middle - away, middle + away)
  return places
}

/** Every straight way from something out to the outline around it, the shortest first. */
function* waysOut({ x, y, w, h }: Area, around: Area): Generator<[Point, Point]> {
  const sides = [
    { isUpright: false, start: x + w, end: around.x + around.w },
    { isUpright: false, start: x, end: around.x },
    { isUpright: true, start: y + h, end: around.y + around.h },
    { isUpright: true, start: y, end: around.y },
  ].toSorted((a, b) => Math.abs(a.end - a.start) - Math.abs(b.end - b.start))
  for (const { isUpright, start, end } of sides)
    for (const place of placesOn(isUpright ? w : h))
      yield isUpright
        ? [{ x: x + place, y: start }, { x: x + place, y: end }]
        : [{ x: start, y: y + place }, { x: end, y: y + place }]
}

function isClear(edge: Edge, points: Point[], obstacles: Area[], { lines }: Ink): boolean {
  const [line] = piecesOf(points)
  const { from, to } = endsOf(edge)
  if (line.w + line.h < Math.max(besideLink, reach[from] + reach[to] + 2)) return false
  if (obstacles.some((area) => near(line, area, besideObstacle))) return false
  return !lines.some(({ piece }) => (line.w ? !piece.h : !piece.w) && near(line, piece, besideLink))
}

const isWithin = (area: Area, around: Area) =>
  area.x >= around.x && area.y >= around.y && area.x + area.w <= around.x + around.w && area.y + area.h <= around.y + around.h

/** Finds where the words and the text of a link can stand on one way out. */
function wordOn(edge: MeasuredEdge, points: Point[], ink: Ink, inner: Area, around: Area): Route | undefined {
  const [start, end] = points
  const { from, to } = edge.words ?? {}
  const others = ink.areas.filter((area) => area !== inner)
  for (const [isFromBelow, isToBelow] of start.y === end.y ? heights : heights.slice(0, 1)) {
    const route: Route = { key: edge.id, points, distances: [], label: null }
    if (from || to) route.ends = {
      ...(from && { from: wordsAt(start, end, from, isFromBelow) }),
      ...(to && { to: wordsAt(end, start, to, isToBelow) }),
    }
    const own = endAreas(edge, route)
    const words = own.filter(({ isMark }) => !isMark).map(({ area }) => area)
    const isBlocked = own.some(({ area }) =>
      near(area, inner, 0) && words.includes(area) ||
      [...others, ...ink.marks, ...ink.lines.map(({ piece }) => piece)].some((other) => near(area, other, textClear)))
    if (isBlocked || !words.every((area) => isWithin(area, around)) || (words.length === 2 && near(words[0], words[1], textClear))) continue
    if (!edge.label) return route
    const marks = own.filter(({ isMark }) => isMark).map(({ area }) => area)
    const text = placeLabel(route, (reads) => linkText(edge, reads),
      { ...ink, areas: [...ink.areas, ...words], marks: [...ink.marks, ...marks] })
    if (!text) continue
    writeLabel(route, text.spot, text.spot.text, text.spot.reads)
    return route
  }
}

/**
 * Draws every link between a group and a table or a group inside it.
 *
 * @param geometry - Everything else is in its place. The routes of these links are replaced.
 * @throws {LayoutError} When one has no side with room for its text.
 */
export function addGroupLinks({ edges, groups }: MeasuredView, geometry: Omit<Geometry, 'solves'>): void {
  const outlines = new Map<string, Outline>([...geometry.groups, ...geometry.boxes].map((area) => [area.id, area]))
  const waiting = new Set(edges.filter((edge) => ownGroup(groups, edge) !== undefined).map(({ id }) => id))
  for (const [i, edge] of edges.entries()) {
    if (!waiting.has(edge.id)) continue
    const around = ownGroup(groups, edge)!
    const inner = outlines.get(edge.from === around ? edge.to : edge.from)!
    const outline = outlines.get(around)!
    const ink = inkOf(edges, geometry, waiting)
    const obstacles = ink.areas.slice(0, geometry.boxes.length + geometry.groups.length).filter((area) => area !== inner)
    const route = firstOf(waysOut(inner, outline), (way) => {
      const points = edge.to === around ? way : way.toReversed()
      return isClear(edge, points, obstacles, ink) ? wordOn(edge, points, ink, inner, outline) : undefined
    })
    if (!route)
      throw new LayoutError(`The link ${edge.id} has no clear way out to its group.`,
        'Shorten its label or link to a part instead.', { link: edge.id })
    geometry.routes[i] = route
    waiting.delete(edge.id)
  }
}

function firstOf<T, R>(items: Iterable<T>, find: (item: T) => R | undefined): R | undefined {
  for (const item of items) {
    const found = find(item)
    if (found) return found
  }
}
