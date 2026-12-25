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
  one: 20,
  maybe: 23,
  any: 23,
  some: 20,
  triangle: 13,
  diamond: 20,
  'hollow-diamond': 20,
}
/** From one baseline of link text to the next. */
export const labelLine = 15
/** The same for the text of a message, which is a size larger. */
export const messageLine = 16

/** The room a participant's name keeps below it for a state. */
export const statusLine = 24

type Shape = Part['shape']
type Bounds = Point & { w: number; h: number }

/** The outlines a flowchart can use. */
export const shapes: Shape[] = [
  'square', 'round', 'diamond', 'cylinder', 'stacked', 'note', 'pill', 'circle', 'ring',
  'hexagon', 'pipe', 'slanted', 'document', 'framed',
]

/** Width of a sloping side. */
export const slopeWidth = 16
/** Gap between complete outlines. */
export const frame = 5
/** A circle keeps its diameter in either direction. */
export const circular = (shape: Shape) => shape === 'circle' || shape === 'ring'

/** The central square inside a circle, or the same fraction of a pill's width. */
export function innerWidth(shape: Shape, width: number) {
  if (circular(shape) || shape === 'pill')
    return Math.floor((width - (shape === 'ring' ? 2 * frame : 0)) * Math.SQRT1_2)
  if (shape === 'slanted' || shape === 'hexagon') return width - 2 * slopeWidth
  return width
}

const close = 1e-6

/** A cubic Bézier with increasing x. Find the distance in from the box at a given x. */
function curve(x: number, a: number, b: number, y0: number, y1: number, y2: number, y3: number) {
  let low = 0
  let high = 1
  for (let i = 0; i < 32; i++) {
    const t = (low + high) / 2
    const u = 1 - t
    if (3 * u * t * (u * a + t * b) + t ** 3 < x) low = t
    else high = t
  }
  const t = (low + high) / 2
  const u = 1 - t
  return u ** 3 * y0 + 3 * u * t * (u * y1 + t * y2) + t ** 3 * y3
}

/** Distance from one side of the layout box to the drawn edge, along a link perpendicular to that side. */
export function inset(shape: Shape, { w, h }: Bounds, horizontal: boolean, far: boolean, along: number) {
  const span = horizontal ? h : w
  const depth = horizontal ? w : h
  const near = Math.min(along, span - along)
  if (shape === 'diamond') return (Math.abs(along - span / 2) * depth) / span
  if (shape === 'slanted') {
    const fromCorner = far ? span - along : along
    return horizontal ? slopeWidth * (1 - fromCorner / h) : h * Math.max(0, 1 - fromCorner / slopeWidth)
  }
  if (shape === 'hexagon')
    return horizontal ? slopeWidth * (1 - 2 * near / h) : h / 2 * Math.max(0, 1 - near / slopeWidth)
  if (circular(shape) || shape === 'pill' || shape === 'framed') {
    const r = shape === 'framed' ? 4 : h / 2
    return r - Math.sqrt(Math.max(0, r ** 2 - Math.max(0, r - near) ** 2))
  }
  if (shape === 'pipe') {
    if (horizontal) return curve(along / h, 0, 1, 7, -2, -2, 7)
    if (near >= 7) return 0
    // A vertical link near the cap meets its cubic at x = 7 - 27t(1-t).
    const t = (1 - Math.sqrt(Math.max(0, 1 - 4 * (7 - near) / 27))) / 2
    return h * t * t * (3 - 2 * t)
  }
  if (shape === 'document') {
    if (!horizontal && far) return curve(along / w, 0.32, 0.72, 4, -10, 18, 6)
    // The two top corners are quadratic curves with control points at the box corners.
    const corner = horizontal ? along : near
    return corner < 4 ? (2 - Math.sqrt(Math.max(0, corner))) ** 2 : 0
  }
  return 0
}

/** Tells whether a link ends on the outer outline, excluding the fold and the gaps between sheets. */
export function onOutline(shape: Shape, box: Bounds, point: Point): boolean {
  const { w, h } = box
  const x = point.x - box.x
  const y = point.y - box.y
  const right = w - x
  const bottom = h - y
  if (Math.min(x, right, y) < -close || (bottom < -close && shape !== 'document')) return false
  if (shape === 'note' && right + close < fold && y + close < fold) return false
  if (shape === 'stacked' && Math.min(Math.max(x, y), Math.max(right, bottom)) + close < 2 * sheet)
    return false
  if (circular(shape) && w !== h) return false
  const side = (horizontal: boolean, far: boolean, along: number, distance: number) =>
    Math.abs(distance - inset(shape, box, horizontal, far, along)) < close
  if (shape === 'document' && bottom < (x < w / 2 ? 4 : 6))
    return side(false, true, x, bottom)
  if (shape === 'pipe' && Math.min(x, right) < 7)
    return side(true, false, y, x) || side(true, true, y, right)
  return side(true, false, y, x) || side(true, true, y, right) ||
    side(false, false, x, y) || side(false, true, x, bottom)
}
