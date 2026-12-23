/** The outlines that layout, the check on published data and the drawing have to agree on. */
import type { End, Part, Point } from './contract.js'

/** How much of each of the two sheets behind a stacked part shows, up and to the right. */
export const sheet = 5
/** The folded corner of a note. */
export const fold = 12
/** How far each end of a link reaches along it, in pixels. */
export const reach: Record<End, number> = {
  none: 0,
  arrow: 8,
  open: 8,
  circle: 9,
  cross: 14,
  'half-top': 8,
  'half-bottom': 8,
}
/** From one baseline of link text to the next. */
export const labelLine = 15
/** The same for the text of a message, which is a size larger. */
export const messageLine = 16

/** The corners a stacked part leaves empty, as the size of each square: top left and bottom right. */
const missing = 2 * sheet
const close = 1e-6

/**
 * Tells whether a point lies on the outline of a part, where a link can end.
 * A stack leaves two corners out, and a note the one that is folded down.
 */
export function onOutline(shape: Part['shape'], box: Point & { w: number; h: number }, point: Point): boolean {
  const x = (Math.abs(point.x - box.x - box.w / 2) * 2) / box.w
  const y = (Math.abs(point.y - box.y - box.h / 2) * 2) / box.h
  const radius = shape === 'diamond' ? x + y : Math.max(x, y)
  if (Math.abs(1 - radius) >= close) return false
  const [left, top] = [point.x - box.x, point.y - box.y]
  const [right, bottom] = [box.w - left, box.h - top]
  if (shape === 'note') return right + close >= fold || top + close >= fold
  if (shape !== 'stacked') return true
  return left + close >= missing || top + close >= missing
    ? right + close >= missing || bottom + close >= missing
    : false
}
