/** Draws the shapes all pictures share, with their color out of register. DESIGN.md has the distances. */
import type { ChartLayer } from '../../render/print.js'
import { element, words } from './elements.js'
import { pair } from './path.js'
import { groundOf, wordsOn } from './roles.js'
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

/** The three layers name the same shape and color, even when a layer hides that color. */
export function layers(kind: ChartLayer['kind'], role: Role) {
  const shape = kind + ':' + role
  return { face: 'face:' + shape, color: 'color:' + shape, line: 'line:' + shape }
}

/** Draws the outline of a named thing, without its words. */
export function plate(area: Area, fill: Role, look: PlateLook): string {
  const box = { ...area, rx: 3 }
  const print = layers(look === 'filled' ? 'plate' : `plate-${look}`, fill)
  const face = look === 'dark' ? 'plate' : 'face'
  const stroke = look === 'dark' ? 'plateStroke' : 'stroke'
  return element('rect', { ...box, fill: 'face', print: print.face }) +
    element('rect', { ...box, transform: 'translate(5,5)', fill, print: print.color }) +
    element('rect', {
      ...box, print: print.line, fill: look === 'filled' ? 'none' : face, stroke, 'stroke-width': 1.25,
    })
}

/** How the name on a plate looks. Its color is a role. */
export interface NameLook {
  size: number
  weight: number
  color: Role
}

/** Draws a plate with the lines of its name in the middle. */
export function namedPlate(area: Area, lines: readonly string[], fill: Role, look: PlateLook, name: NameLook): string {
  const { size } = name
  // A line's baseline is about a third of its size under its middle, and lines are 1.3 sizes apart.
  const baseline = area.y + area.height / 2 + size * (0.35 - (lines.length - 1) * 0.65)
  return plate(area, fill, look) + words(lines, area.x + area.width / 2, baseline, { ...name, anchor: 'middle' })
}

/** The role for words on a plate, such as `on-fill1`. */
export function wordsOnPlate(fill: Role, look: PlateLook): Role {
  return look === 'filled' ? wordsOn(fill) : look === 'dark' ? 'onPlate' : 'ink'
}

/** Draws a round mark around its middle. */
export function dot(x: number, y: number, radius: number, fill: Role): string {
  const print = layers('dot', fill)
  const circle = { cx: x, cy: y, r: radius }
  return element('circle', { ...circle, fill: 'face', print: print.face }) +
    element('circle', { ...circle, fill, print: print.color, transform: 'translate(3,3)' }) +
    element('circle', { ...circle, fill: 'none', print: print.line, stroke: 'stroke', 'stroke-width': 1.25 })
}

/** Draws the ink line of a track without its band, over what crosses it. */
export function ink(d: string, fill: Role): string {
  return element('path', { d, print: layers('track', fill).line, fill: 'none', stroke: 'stroke', 'stroke-width': 2 })
}

/**
 * Draws a line in ink over a band of its fill.
 *
 * @param d - A path as `parseMarked` reads it, with only `M`, `L`, `Q` and absolute places.
 */
export function track(d: string, fill: Role, band = 6): string {
  return element('path', {
    d, print: layers('track', fill).color, transform: 'translate(3,3)', fill: 'none', stroke: fill, 'stroke-width': band,
  }) + ink(d, fill)
}

const nameSize = 14

/** How far below the top of a section its content can start, when its name has this many lines. */
export const sectionHead = (lines: number) => (lines ? 32 + (lines - 1) * 1.3 * nameSize : 0)

/**
 * Draws the outline and the offset ground of a section, and its name.
 *
 * @param fill - The section's fill. The ground follows it.
 * @param name - The lines of its name, wrapped at 14 px and a weight of 500. None for a section without a name.
 */
export function section(
  area: Area, fill: Role, name: readonly string[], nameX?: number,
): { ground: string; outline: string } {
  const box = { ...area, rx: 3 }
  const color = groundOf(fill)
  const print = layers('area', color)
  const ground = element('rect', { ...box, fill: color, transform: 'translate(5,5)', print: print.color })
  const outline = element('rect', {
    ...box, print: print.line, fill: 'none', stroke: 'stroke', 'stroke-width': 1.25,
  }) +
    words(name, nameX ?? area.x + 12, area.y + 22, { color: 'heading', size: nameSize, weight: 500 })
  return { ground, outline }
}

/**
 * Draws an arrowhead of 9 by 10 px with its tip at a place.
 *
 * @param color - The role of the line it ends, when that isn't stroke.
 */
export function arrowhead(
  x: number, y: number, towards: 'up' | 'down' | 'left' | 'right', color: Role = 'stroke',
): string {
  const angle = { up: -90, down: 90, left: 180, right: 0 }[towards]
  // Forced colors take away every fill but stroke's, and give an edge of no width one that can be seen.
  const edge = color === 'stroke' ? {} : { stroke: color, 'stroke-width': 0 }
  return element('path', {
    d: 'M0,0L-9,-5L-9,5Z', fill: color, ...edge, print: 'head',
    transform: `translate(${pair(x, y)}) rotate(${angle})`,
  })
}
