/** Prints squared paper behind a standalone SVG, and behind the map of a figure. */
import type { Rect } from '../contract.js'
import { stroke } from './plates.js'
import type { Ground } from './print.js'

const faint = 0.085
const square = 16

/** Each dash of a stroke as wide as the sheet is one grid line. */
export function grid({ x, w, h }: Pick<Rect, 'x' | 'w' | 'h'>, { palette, mode }: Ground): string {
  const ink = stroke({ token: 'ink', value: palette[mode].ink, mode })
  return `<g class="relay-grid" ${ink} stroke-opacity="${faint}" pointer-events="none">` +
    `<path d="M${x} ${h / 2}h${w}" stroke-width="${h}" stroke-dasharray="1 ${square - 1}"/>` +
    `<path d="M${x + w / 2} 0v${h}" stroke-width="${w}" stroke-dasharray="1 ${square - 1}"/></g>`
}

const rules = (side: string) =>
  `linear-gradient(to ${side},color-mix(in srgb,var(--relay-ink) ${faint * 100}%,transparent) 1px,transparent 1px) ` +
  `0 0/${square}px ${square}px local`

/**
 * The same squares as a CSS background. A map can hold several drawings, such as the sections of a plan or a key
 * that stays in sight, and one background goes on behind all of them.
 */
export const squares = [rules('right'), rules('bottom')].join(',')
