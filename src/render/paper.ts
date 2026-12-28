/** Prints squared paper behind the drawing, including in a standalone SVG. */
import type { Rect } from '../contract.js'
import { stroke } from './plates.js'
import type { Ground } from './print.js'

/** Each dash of a stroke as wide as the sheet is one grid line. */
export function grid({ x, w, h }: Pick<Rect, 'x' | 'w' | 'h'>, { palette, mode }: Ground): string {
  const ink = stroke({ token: 'ink', value: palette[mode].ink, mode })
  return '<style>@media print,(forced-colors:active){svg .relay-grid{display:none}}' +
    '@media(prefers-color-scheme:dark){[data-mode=auto] svg .relay-grid{stroke-opacity:.09}}</style>' +
    `<g class="relay-grid" ${ink} stroke-opacity="${mode === 'dark' ? 0.09 : 0.08}" pointer-events="none">` +
    `<path d="M${x} ${h / 2}h${w}" stroke-width="${h}" stroke-dasharray="1 15"/>` +
    `<path d="M${x + w / 2} 0v${h}" stroke-width="${w}" stroke-dasharray="1 15"/></g>`
}
