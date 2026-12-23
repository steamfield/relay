/** Draws a link between a group and something inside it, straight to the nearest side of the group. */
import { endsOf } from '../contract.js'
import type { Edge, Group, Point, View } from '../contract.js'
import { reach } from '../outline.js'
import { LayoutError } from './error.js'
import { ownGroup } from './nesting.js'

/** A part, a group, a heading or one straight piece of a link. */
export interface Area extends Point {
  w: number
  h: number
}

/** Text in lines. `rise` is how much taller it is than one line. */
export interface TextSize {
  lines: string[]
  w: number
  rise: number
}

/** A link with its text measured. `text` is empty without one, and `words` are at its ends. */
export type MeasuredEdge = Edge & {
  text?: '' | { w: number; rise: number }
  words?: { from?: TextSize; to?: TextSize }
}
/** A view whose link text is measured. */
export type MeasuredView = Omit<View, 'edges'> & { edges: MeasuredEdge[] }

/** From this many links with text on, one side of a part has no room for all of them. */
const manyTexts = 3

/**
 * Finds the links that share a part or a group with too many others for one side of it. They go out on
 * different sides.
 *
 * @param own - The links between a group and something inside it.
 * @param minimum - Try two on separate sides only when their labels could not share one.
 */
export function spreadLinks(groups: Group[], own: MeasuredEdge[], minimum = manyTexts): Set<MeasuredEdge> {
  const texts = own.filter(({ text }) => text)
  const innerOf = (edge: MeasuredEdge) => (ownGroup(groups, edge) === edge.to ? edge.from : edge.to)
  return new Set(
    texts.filter((edge) => texts.filter((other) => innerOf(other) === innerOf(edge)).length >= minimum),
  )
}

/** From a link to a part or a heading that it passes. */
const besideObstacle = 8
/** From a link to another one that runs beside it. */
const besideLink = 12
/** From a link to the corner of what it starts at. */
const corner = 12
/** How far apart the places are that a link is tried at. */
const stride = 4

/** The straight pieces of a link. */
export function piecesOf(points: Point[]): Area[] {
  return points.slice(1).map((b, i) => {
    const a = points[i]
    return { x: Math.min(a.x, b.x), y: Math.min(a.y, b.y), w: Math.abs(a.x - b.x), h: Math.abs(a.y - b.y) }
  })
}

/** The places on a side of this length, from the middle outward. */
function placesOn(length: number): number[] {
  const middle = Math.round(length / 2)
  const places = [middle]
  for (let away = stride; middle - away >= corner; away += stride) places.push(middle - away, middle + away)
  return places
}

/** How long a link has to be for its ends, and for its text when it has any. */
function leastLength(edge: MeasuredEdge, upright: boolean): number {
  const ends = endsOf(edge)
  const bare = Math.max(12, reach[ends.from] + reach[ends.to] + 2)
  if (!edge.text) return bare
  return Math.max(bare, upright ? 36 + edge.text.rise : edge.text.w + 24)
}

const near = (a: Area, b: Area, gap: number) =>
  a.x < b.x + b.w + gap && a.x + a.w + gap > b.x && a.y < b.y + b.h + gap && a.y + a.h + gap > b.y

/**
 * Finds the shortest straight way from something inside a group to the group's outline. It can cross other links.
 *
 * @param obstacles - Every other part, and every heading.
 * @param links - The straight pieces of the links placed so far.
 * @param spread - Try the middle of every side before any other place.
 * @returns The link's two points, in its own direction.
 * @throws {LayoutError} When every way is blocked or too short.
 */
export function straightOut(
  edge: MeasuredEdge,
  inner: Area,
  group: Area & { id: string },
  obstacles: Area[],
  links: Area[],
  spread = false,
): Point[] {
  const right = inner.x + inner.w
  const bottom = inner.y + inner.h
  const sides = [
    { upright: false, start: right, end: group.x + group.w },
    { upright: false, start: inner.x, end: group.x },
    { upright: true, start: bottom, end: group.y + group.h },
    { upright: true, start: inner.y, end: group.y },
  ].map((side) => ({ ...side, length: Math.abs(side.end - side.start) }))
  const nearest = sides
    .toSorted((a, b) => a.length - b.length)
    .filter(({ length, upright }) => length >= leastLength(edge, upright))
    .map((side) => ({ ...side, places: placesOn(side.upright ? inner.w : inner.h) }))
  const middles = nearest.map((side) => ({ ...side, places: side.places.slice(0, 1) }))
  for (const { upright, start, end, places } of spread ? [...middles, ...nearest] : nearest) {
    for (const place of places) {
      const at = (along: number): Point =>
        upright ? { x: inner.x + place, y: along } : { x: along, y: inner.y + place }
      const points = [at(start), at(end)]
      const [line] = piecesOf(points)
      const beside = links.filter((link) => (upright ? !link.w : !link.h))
      if (obstacles.some((area) => near(line, area, besideObstacle))) continue
      if (beside.some((link) => near(line, link, besideLink))) continue
      return edge.to === group.id ? points : points.reverse()
    }
  }
  throw new LayoutError(
    `The link ${edge.id} has no clear way out to its group.`,
    'Shorten its label or link to a part instead.',
    { link: edge.id },
  )
}
