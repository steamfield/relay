/** Finds the corners of a shape from its markup, for a print that draws along its outline or inside it. */
import type { Shape } from '../print.js'

export type Point = [x: number, y: number]
type Box = Shape['box']

/** Straight pieces that stand for one curve. */
const pieces = 12

/** Reads the value of an attribute that Relay wrote. */
export const attribute = (markup: string, name: string) => new RegExp(`(?:^| )${name}="([^"]*)"`).exec(markup)?.[1]

/** Follows a curve with one or two control points. */
function curve(from: Point, controls: Point[], to: Point): Point[] {
  const [first, second = first] = controls
  const quadratic = controls.length === 1
  return Array.from({ length: pieces }, (_, i) => {
    const t = (i + 1) / pieces, u = 1 - t
    const weights = quadratic ? [u * u, 2 * u * t, 0, t * t] : [u ** 3, 3 * u * u * t, 3 * u * t * t, t ** 3]
    const along = (axis: 0 | 1) =>
      weights[0] * from[axis] + weights[1] * first[axis] + weights[2] * second[axis] + weights[3] * to[axis]
    return [along(0), along(1)] as Point
  })
}

/** Follows an arc of at most half a circle, which is all Relay writes. */
function arc(from: Point, radius: number, clockwise: boolean, to: Point): Point[] {
  const [dx, dy] = [(to[0] - from[0]) / 2, (to[1] - from[1]) / 2]
  const half = Math.hypot(dx, dy)
  if (!half) return []
  const away = Math.sqrt(Math.max(0, radius ** 2 - half ** 2)) / half * (clockwise ? 1 : -1)
  const [cx, cy] = [from[0] + dx - dy * away, from[1] + dy + dx * away]
  const start = Math.atan2(from[1] - cy, from[0] - cx)
  const turn = 2 * Math.asin(Math.min(1, half / radius)) * (clockwise ? 1 : -1)
  return Array.from({ length: pieces }, (_, i) => {
    const angle = start + turn * (i + 1) / pieces
    return [cx + radius * Math.cos(angle), cy + radius * Math.sin(angle)] as Point
  })
}

/** Turns a closed path into the corners of its outlines. */
function outlinesOf(d: string): Point[][] {
  const outlines: Point[][] = []
  let at: Point = [0, 0]
  for (const [, letter, written] of d.matchAll(/([a-z])([^a-z]*)/gi)) {
    const numbers = [...written.matchAll(/-?[\d.]+(?:e-?\d+)?/g)].map(Number)
    const command = letter.toUpperCase()
    const [ox, oy] = letter === command ? [0, 0] : at
    const points: Point[] = []
    if (command === 'H') points.push([ox + numbers[0], at[1]])
    else if (command === 'V') points.push([at[0], oy + numbers[0]])
    else for (let i = command === 'A' ? 5 : 0; i + 1 < numbers.length; i += 2)
      points.push([ox + numbers[i], oy + numbers[i + 1]])
    const next = points.at(-1)
    if (!next) continue
    if (command === 'M') outlines.push([])
    const drawn = command === 'A' ? arc(at, numbers[0], numbers[4] === 1, next)
      : command === 'Q' || command === 'C' ? curve(at, points.slice(0, -1), next) : points
    outlines.at(-1)!.push(...drawn)
    at = next
  }
  return outlines
}

const loop = (cx: number, cy: number, r: number): Point[] => {
  const left: Point = [cx - r, cy], right: Point = [cx + r, cy]
  return [...arc(left, r, true, right), ...arc(right, r, true, left)]
}

function rounded({ x, y, w, h }: Box, radius: number): Point[] {
  const r = Math.min(radius, w / 2, h / 2)
  const [right, bottom] = [x + w, y + h]
  if (!r) return [[x, y], [right, y], [right, bottom], [x, bottom]]
  const corner = (from: Point, to: Point): Point[] => [from, ...arc(from, r, true, to)]
  return [
    ...corner([x, y + r], [x + r, y]), ...corner([right - r, y], [right, y + r]),
    ...corner([right, bottom - r], [right - r, bottom]), ...corner([x + r, bottom], [x, bottom - r]),
  ]
}

/** Finds the outlines of a shape from the attributes that place it. */
export function outlinesIn(geometry: (name: string) => string | undefined): Point[][] {
  const d = geometry('d')
  if (d) return outlinesOf(d)
  const number = (name: string) => Number(geometry(name) ?? 0)
  if (geometry('r')) return [loop(number('cx'), number('cy'), number('r'))]
  return [rounded({ x: number('x'), y: number('y'), w: number('width'), h: number('height') }, number('rx'))]
}

/** The box around all the outlines. */
export function boundsOf(outlines: Point[][]): Box {
  const [xs, ys] = [0, 1].map((axis) => outlines.flat().map((point) => point[axis]))
  const [x, y] = [Math.min(...xs), Math.min(...ys)]
  return { x, y, w: Math.max(...xs) - x, h: Math.max(...ys) - y }
}
