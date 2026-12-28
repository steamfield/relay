/** Prints squared paper behind the drawing, including in a standalone SVG. */
import type { Rect } from '../contract.js'
import { stroke } from './plates.js'
import type { Ground } from './print.js'

/** Each dash of a stroke as wide as the sheet is one grid line. */
export function grid({ x, w, h }: Pick<Rect, 'x' | 'w' | 'h'>, { palette, mode }: Ground): string {
  const ink = stroke({ token: 'ink', value: palette[mode].ink, mode })
  return `<g class="relay-grid" ${ink} stroke-opacity="0.085" pointer-events="none">` +
    `<path d="M${x} ${h / 2}h${w}" stroke-width="${h}" stroke-dasharray="1 15"/>` +
    `<path d="M${x + w / 2} 0v${h}" stroke-width="${w}" stroke-dasharray="1 15"/></g>`
}
