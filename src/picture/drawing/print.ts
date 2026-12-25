/** Draws the shapes all pictures share, with their color out of register. DESIGN.md has the distances. */
import type { Role } from './elements.js'

/** A place and a size in pixels. */
export interface Area {
  x: number
  y: number
  width: number
  height: number
}

/** How much of its fill a plate shows. `dark` is plate, for where a drawing starts. */
export type PlateLook = 'filled' | 'edge' | 'dark'

/** Draws the outline of a named thing, without its words. */
export function plate(area: Area, fill: Role, look: PlateLook): string {
  throw new Error('not implemented: plate ' + area + fill + look)
}

/** The role for words on a plate, such as `on-fill1`. */
export function wordsOnPlate(fill: Role, look: PlateLook): Role {
  throw new Error('not implemented: wordsOnPlate ' + fill + look)
}

/** Draws a round mark around its middle. */
export function dot(x: number, y: number, radius: number, fill: Role): string {
  throw new Error('not implemented: dot ' + x + y + radius + fill)
}

/**
 * Draws a line in ink over a band of its fill.
 *
 * @param d - A path as `parseMarked` reads it, with only `M`, `L`, `Q` and absolute places.
 */
export function track(d: string, fill: Role, band = 6): string {
  throw new Error('not implemented: track ' + d + fill + band)
}

/** Draws the outline and the offset ground of a section, and its name. `fill` is its fill, and the ground follows it. */
export function section(area: Area, fill: Role, name: string, nameX?: number): { ground: string; outline: string } {
  throw new Error('not implemented: section ' + area + fill + name + nameX)
}

/** Draws an arrowhead of 9 by 10 px in stroke with its tip at a place. */
export function arrowhead(x: number, y: number, towards: 'up' | 'down' | 'left' | 'right'): string {
  throw new Error('not implemented: arrowhead ' + x + y + towards)
}
