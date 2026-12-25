/** Writes paths with level and upright lines and round corners. */

export type Point = readonly [x: number, y: number]

/**
 * Joins points with straight lines, and rounds each corner. A corner whose lines are too short for the radius gets
 * half of the shorter one.
 */
export function rounded(points: readonly Point[], radius: number): string {
  throw new Error('not implemented: rounded ' + points + radius)
}
