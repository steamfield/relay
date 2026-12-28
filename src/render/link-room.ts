/** Makes the links of a crowded drawing thin enough to tell apart. */
import type { Geometry, Point, Route } from '../contract.js'
import type { Links } from './look.js'

/** The least paper between two links, in pixels. */
const apart = 1.5
/** Relay's own weights. A theme's links are never made thinner than these, because every layout has room for them. */
const thinnest = { rest: 1.5, main: 2, active: 2.5, held: 3 }
/** How wide an arrowhead is before a theme scales it. */
const headWidth = 9

/** A straight stretch of a link. `at` is its place across, and `from` and `to` are its ends along. */
interface Stretch {
  link: number
  upright: boolean
  at: number
  from: number
  to: number
  /** It touches a part, so it can have a head. */
  ends: boolean
}

function stretch(link: number, a: Point, b: Point, ends: boolean): Stretch | undefined {
  if (a.x === b.x) return { link, upright: true, at: a.x, from: Math.min(a.y, b.y), to: Math.max(a.y, b.y), ends }
  if (a.y === b.y) return { link, upright: false, at: a.y, from: Math.min(a.x, b.x), to: Math.max(a.x, b.x), ends }
}

function stretchesOf(routes: Route[]): Stretch[] {
  return routes.flatMap(({ points }, link) => points.slice(1).flatMap((point, i) =>
    stretch(link, points[i], point, i === 0 || i === points.length - 2) ?? []))
}

/** Finds how close two links come where they run side by side: anywhere, and where both meet a part. */
function closest(routes: Route[]) {
  const stretches = stretchesOf(routes)
  let lines = Infinity, heads = Infinity
  for (const [i, a] of stretches.entries()) {
    for (const b of stretches.slice(i + 1)) {
      if (a.link === b.link || a.upright !== b.upright) continue
      if (Math.min(a.to, b.to) <= Math.max(a.from, b.from)) continue
      const distance = Math.abs(a.at - b.at)
      lines = Math.min(lines, distance)
      if (a.ends && b.ends) heads = Math.min(heads, distance)
    }
  }
  return { lines, heads }
}

/**
 * Returns the theme's links, or thinner ones when two in this drawing would touch. All four weights give up the
 * same, so their order stays, and the heads shrink with them.
 */
export function fit({ routes }: Geometry, links: Links): Links {
  const { lines, heads } = closest(routes)
  const excess = Math.max(0, links.held + apart - lines)
  const thinner = (name: keyof typeof thinnest) =>
    Math.max(Math.min(links[name], thinnest[name]), links[name] - excess)
  const rest = thinner('rest')
  const head = Math.min(links.head * (rest / links.rest), (heads - apart) / headWidth)
  return {
    ...links, rest, main: thinner('main'), active: thinner('active'), held: thinner('held'),
    head: Math.max(Math.min(links.head, 1), head),
  }
}
