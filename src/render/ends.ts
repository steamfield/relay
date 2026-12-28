/** Draws a link's written ends and the marks that take their place during a delivery. */
import { endsOf, type Edge, type LinkEnd, type Point, type Transfer } from '../contract.js'
import { reach } from '../outline.js'
import type { DrawnLook } from './look.js'
import { fill, stroke, type Color } from './plates.js'

type Mark = LinkEnd | Exclude<Transfer['tone'], ''>

/**
 * The ends of a link outside ER and class diagrams. Those two draw their own, so a page with neither doesn't
 * load them.
 */
export const plainEnds = (edge: Edge) => endsOf(edge) as { from: LinkEnd; to: LinkEnd }

/** Replaces the receiving end at departure. The default arrow follows a reply back along the link. */
export function marksFor(edge: Edge, delivery?: Transfer): { from: Mark; to: Mark } {
  const written = plainEnds(edge)
  if (!delivery) return written
  const arrival = delivery.tone || 'arrow'
  if (delivery.reverse) return { from: arrival, to: edge.ends ? written.to : 'none' }
  return { from: written.from, to: arrival }
}

/** Distance in pixels from the part to the end of the stroke. Filled arrows cover the stroke. */
export const gap: Record<Mark, number> = {
  none: 0,
  arrow: 0,
  blocked: 0,
  attention: 0,
  open: 1,
  circle: 9,
  cross: 5,
  'half-top': 0,
  'half-bottom': 0,
}

const arrow = 'M0 0L-8 -4.5V4.5Z'
const heads = {
  arrow,
  'half-top': 'M0 0L-8 -4.5V0Z',
  'half-bottom': 'M0 0L-8 4.5V0Z',
  blocked: 'M-2 -6H-4V6H-2Z M-5 0L-13 -4.5V4.5Z',
  attention: arrow + ' M-11 0V10H-16L-14 8L-16 6H-9.5V0Z',
}

/** A scaled end must fit before the first turn. The two delivery symbols keep their own size. */
export function scaleOf(kind: Mark, head: number) {
  if (head === 1 || kind === 'none' || kind === 'blocked' || kind === 'attention') return 1
  return Math.min(head, Math.max(1, 12 / reach[kind]))
}

/** Draws one mark pointing along the last segment towards the part. Filled heads inherit the group ink. */
export function mark(kind: Mark, at: Point, before: Point, color: Color, paper: Color, scale = 1) {
  if (kind === 'none') return ''
  const angle = (Math.atan2(at.y - before.y, at.x - before.x) * 180) / Math.PI
  const size = scale === 1 ? '' : ` scale(${scale})`
  const transform = `transform="translate(${at.x} ${at.y}) rotate(${angle})${size}"`
  switch (kind) {
    case 'circle':
      return (
        `<circle data-end="circle" ${transform} cx="-5" r="4" ${fill(paper)} ` +
        `${stroke(color)} stroke-width="1.6"/>`
      )
    case 'cross':
      return (
        `<path data-end="cross" ${transform} d="M-14 -5L-4 5M-14 5L-4 -5" fill="none" ` +
        `${stroke(color)} stroke-width="2" stroke-linecap="round"/>`
      )
    case 'open':
      return (
        `<path data-end="open" ${transform} d="M-8 -5L0 0L-8 5" fill="none" ${stroke(color)} ` +
        'stroke-width="1.75" stroke-linejoin="round" stroke-linecap="round"/>'
      )
    default:
      return `<path ${transform} d="${heads[kind]}"/>`
  }
}

/**
 * How much a mark grows with the lines of the theme, on a message and in the key. A message to its own sender leaves
 * 12 px before its first turn, and a mark is drawn 1 px longer than `reach` says. One that is longer already never grows.
 */
export const messageScale = (end: LinkEnd, head: number) => Math.min(head, Math.max(1, 12 / (reach[end] + 1)))

/** A message points horizontally. Reflect its head so the upper half stays above a leftward arrow. */
export function messageHead(kind: LinkEnd, at: Point, before: Point, color: Color, paper: Color, scale = 1) {
  if (kind !== 'arrow' && kind !== 'half-top' && kind !== 'half-bottom')
    return mark(kind, at, before, color, paper, scale)
  const top = kind === 'half-bottom' ? 0 : -5
  const bottom = kind === 'half-top' ? 0 : 5
  const flip = at.x < before.x ? ' scale(-1 1)' : ''
  const place = `translate(${at.x} ${at.y})${flip}${scale === 1 ? '' : ` scale(${scale})`}`
  return `<path transform="${place}" d="M0 0L-9 ${top}V${bottom}Z" ${fill(color)}/>`
}

/** A lifeline is a guide for the eye, so in the drawing and in the key it's never heavier than the messages it joins. */
export const guideWeight = ({ line, link }: DrawnLook) => Math.min(line.area ?? line.rest, link.rest)
