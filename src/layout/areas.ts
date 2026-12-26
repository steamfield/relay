/** Compares the areas of a drawing, and gives the ones that links and headings cover. */
import type { Geometry, Point } from '../contract.js'
import type { Area } from './measured.js'

/** Tells whether two areas are closer than a gap. */
export const near = (a: Area, b: Area, gap: number): boolean =>
  a.x < b.x + b.w + gap && a.x + a.w + gap > b.x && a.y < b.y + b.h + gap && a.y + a.h + gap > b.y

/** The straight pieces of a link. */
export function piecesOf(points: Point[]): Area[] {
  return points.slice(1).map((b, i) => {
    const a = points[i]
    return { x: Math.min(a.x, b.x), y: Math.min(a.y, b.y), w: Math.abs(a.x - b.x), h: Math.abs(a.y - b.y) }
  })
}

type Heading = Pick<Geometry['groups'][number], 'headingX' | 'headingY' | 'headingWidth'>

/**
 * What the heading of a group covers in a finished drawing. The `headingArea` in `headings.ts` starts 1 px
 * higher, and is what links and text keep out of while they are placed.
 */
export function drawnHeading({ headingX, headingY, headingWidth }: Heading): Area {
  return { x: headingX, y: headingY - 14, w: headingWidth, h: 19 }
}
