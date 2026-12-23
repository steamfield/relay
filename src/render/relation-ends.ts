/** Draws the marks at the ends of a relation, and the line between them. */
import type { Edge, End, Point } from '../contract.js'
import { fill, stroke, type Color } from './plates.js'

type RelationEnd = Extract<End, 'one' | 'maybe' | 'any' | 'some'>
interface Drawing {
  d: string
  /** From the part to where the line stops, in pixels. */
  gap: number
  /** From the part to the middle of the ring that means there can be none. */
  ring?: number
}

/** Three toes that open towards the part, so there can be several of it. */
const toes = 'M-13 0L0 -7M-13 0L0 7M-13 0H0'
/** Each drawing ends at the part, at 0, and its line arrives from the left. */
const drawings: Record<RelationEnd, Drawing> = {
  one: { d: 'M-8 -6V6M-13 -6V6M-20 0H0', gap: 20 },
  maybe: { d: 'M-8 -6V6M-13 0H0', gap: 20, ring: 18 },
  any: { d: toes, gap: 20, ring: 18 },
  some: { d: toes + 'M-17 -6V6M-20 0H-13', gap: 20 },
}
const isDrawn = (end: End): end is RelationEnd => end in drawings

/** How far from the part the line stops. An end without a mark lets the line reach it. */
export const relationGap = (end: End) => (isDrawn(end) ? drawings[end].gap : 0)

/**
 * Draws one mark, pointing along the last stretch of the link towards the part.
 *
 * @param before - The corner before the end, which gives the direction.
 */
export function relationEnd(end: End, at: Point, before: Point, color: Color, paper: Color) {
  if (!isDrawn(end)) return ''
  const { d, ring } = drawings[end]
  const angle = (Math.atan2(at.y - before.y, at.x - before.x) * 180) / Math.PI
  return (
    `<g transform="translate(${at.x} ${at.y}) rotate(${angle})" ${stroke(color)} stroke-width="1.5" ` +
    `stroke-linejoin="round" stroke-linecap="round"><path d="${d}" fill="none"/>` +
    (ring ? `<circle cx="${-ring}" r="4.5" ${fill(paper)}/>` : '') +
    '</g>'
  )
}

/** Draws the line of a relation, on the map and in the legend. */
export function relationLine(d: string, style: Edge['style'], color: Color) {
  const dash = style === 'dotted' ? ' stroke-dasharray="4 5" stroke-linecap="round"' : ''
  return `<path d="${d}" fill="none" ${stroke(color)} stroke-width="1.5"${dash}/>`
}
