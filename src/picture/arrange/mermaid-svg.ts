/** What the arrangements share for correcting Mermaid's SVG: how wide words can be, places in it, and its view box. */
import { rowWidth } from '../../layout/type.mjs'

/** A rectangle in a drawing, in its own units. */
export interface Box {
  x: number
  y: number
  width: number
  height: number
}

/** The font size `rowWidth` measures, in pixels. */
const measured = 13
const viewBox = /viewBox="([-\d.]+) ([-\d.]+) ([\d.]+) ([\d.]+)"/

/** How wide words can be in a reader's font at a size in pixels. Mermaid measures with a narrower font. */
export const textWidth = (words: string, size: number, isBold = false) => (rowWidth(words, isBold) * size) / measured

/** Rounds a place to three digits, which is all a marked drawing can have. */
export const rounded = (value: number) => Math.round(value * 1000) / 1000

/** @throws If the drawing has no view box. */
export function viewBoxOf(svg: string): Box {
  const found = viewBox.exec(svg)
  if (!found) throw new Error('Mermaid drew something without a view box.')
  const [x, y, width, height] = found.slice(1).map(Number)
  return { x, y, width, height }
}

/** @throws If the drawing has no view box. */
export function withViewBox(svg: string, box: Partial<Box>): string {
  const { x, y, width, height } = { ...viewBoxOf(svg), ...box }
  return svg.replace(viewBox, `viewBox="${[x, y, width, height].map(rounded).join(' ')}"`)
}
