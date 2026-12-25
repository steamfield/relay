/** Writes paths with level and upright lines and round corners. */
import { short } from './elements.js'

/** A position in a marked path. */
export const pair = (x: number, y: number) => short(x) + ',' + short(y)

/** A place in a drawing. */
export type Point = readonly [x: number, y: number]

/**
 * Joins points with straight lines, and rounds each corner. A corner whose lines are too short for the radius gets
 * half of the shorter one.
 */
export function rounded(points: readonly Point[], radius: number): string {
  return points.map(([x, y], i) => {
    if (!i) return 'M' + pair(x, y)
    const next = points[i + 1]
    const [a, b] = points[i - 1]
    if (!next || a === next[0] || b === next[1]) return 'L' + pair(x, y)
    const [c, d] = next
    const r = Math.min(radius, Math.hypot(a - x, b - y) / 2, Math.hypot(c - x, d - y) / 2)
    const toward = (u: number, v: number) => pair(x + Math.sign(u - x) * r, y + Math.sign(v - y) * r)
    return 'L' + toward(a, b) + 'Q' + pair(x, y) + ' ' + toward(c, d)
  }).join('')
}
