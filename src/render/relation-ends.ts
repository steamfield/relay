/**
 * Draws the marks at the ends of a relation, and the line between them. A mark says how many, and layout keeps words
 * 14 px from it, so it has one size in every theme.
 */
import type { Edge, End, Point } from '../contract.js'
import type { DrawnLook } from './look.js'
import { fill, stroke, type Color, type Plates } from './plates.js'

type RelationEnd = Extract<
  End, 'one' | 'maybe' | 'any' | 'some' | 'triangle' | 'diamond' | 'hollow-diamond' | 'open'
>
interface Drawing {
  d: string
  /** From the part to where the line stops, in pixels. */
  gap: number
  /** From the part to the middle of the ring that means there can be none. */
  ring?: number
  /** What fills a closed drawing. A hollow one hides what is behind it. */
  inside?: 'paper' | 'stroke'
}

/** Three toes that open towards the part, so there can be several of it. */
const toes = 'M-13 0L0 -7M-13 0L0 7M-13 0H0'
const diamond = 'M0 0L-10 -6L-20 0L-10 6Z'
/** Each drawing ends at the part, at 0, and its line arrives from the left. */
const drawings: Record<RelationEnd, Drawing> = {
  one: { d: 'M-8 -6V6M-13 -6V6M-20 0H0', gap: 20 },
  maybe: { d: 'M-8 -6V6M-13 0H0', gap: 20, ring: 18 },
  any: { d: toes, gap: 20, ring: 18 },
  some: { d: toes + 'M-17 -6V6M-20 0H-13', gap: 20 },
  triangle: { d: 'M0 0L-13 -7.5V7.5Z', gap: 13, inside: 'paper' },
  diamond: { d: diamond, gap: 20, inside: 'stroke' },
  'hollow-diamond': { d: diamond, gap: 20, inside: 'paper' },
  open: { d: 'M-8 -5L0 0L-8 5', gap: 1 },
}
const isDrawn = (end: End): end is RelationEnd => end in drawings

/** Two bars of a mark are 5 px apart. A line of half that keeps them two. */
const widestMark = 2.5

/** How far from the part the line stops. An end without a mark lets the line reach it. */
export const relationGap = (end: End) => (isDrawn(end) ? drawings[end].gap : 0)

/**
 * Draws one mark, pointing along the last stretch of the link towards the part.
 *
 * @param before - The corner before the end, which gives the direction.
 */
export function relationEnd(end: End, at: Point, before: Point, { ordinary: p, look }: Plates) {
  if (!isDrawn(end)) return ''
  const weight = Math.min(look.link.rest, widestMark)
  const { d, ring, inside } = drawings[end]
  const angle = (Math.atan2(at.y - before.y, at.x - before.x) * 180) / Math.PI
  return (
    `<g transform="translate(${at.x} ${at.y}) rotate(${angle})" ${stroke(p.stroke)} stroke-width="${weight}" ` +
    `stroke-linejoin="round" stroke-linecap="round"><path d="${d}" ${inside ? fill(p[inside]) : 'fill="none"'}/>` +
    (ring ? `<circle cx="${-ring}" r="4.5" ${fill(p.paper)}/>` : '') +
    '</g>'
  )
}

/** Draws the line of a relation, on the map and in the legend. */
export function relationLine(d: string, style: Edge['style'], color: Color, { rest }: DrawnLook['link']) {
  // The round caps reach into the gaps, so a heavy line needs wider ones to stay dotted.
  const dash = style === 'dotted' ? ` stroke-dasharray="4 ${Math.max(5, rest + 2.5)}" stroke-linecap="round"` : ''
  return `<path d="${d}" fill="none" ${stroke(color)} stroke-width="${rest}"${dash}/>`
}
