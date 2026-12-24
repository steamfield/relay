/** Finds the parts of an XY chart in what Mermaid drew: its series, bars, axes and texts. */
import type { Box } from './mermaid-svg.js'

/** One text of Mermaid's, with its place taken from its `transform`. */
export interface Placed {
  x: number
  y: number
  words: string
}

/** The font size of names and numbers. */
export const textSize = 14
/** How far apart two places can be that Mermaid rounded from the same number. */
export const rounding = 0.05

const inner = String.raw`(?:<(?!/?g[ >])[^>]*>|[^<])*`
/** The group of one series. */
export const plotGroup = new RegExp(
  `<g class="(bar|line)-plot-\\d+"(?:/>|>${inner}(?:<g class="labels">${inner}</g>)?</g>)`,
  'g',
)
export const bar = /(<rect )x="([^"]+)" y="([^"]+)" width="([^"]+)" height="([^"]+)"/g
export const placedText = /<text [^>]*transform="translate\(([-\d.]+),([-\d.]+)\)[^>]*>(.*?)<\/text>/gs
/** The line that bars start from. */
export const axisLine = /(<g class="axisl?-line"><path d=")M([-\d.]+),([-\d.]+)L([-\d.]+),([-\d.]+)"/
/** The names or numbers of one axis. */
export const labelsOf = (axis: string) =>
  new RegExp(`(<g class="${axis}-axis">(?:<g class="axisl?-line">${inner}</g>)?<g class="label">)(${inner})(?=</g>)`)

/** Whether two places are the same one. */
export const isAt = (a: number, b: number) => Math.abs(a - b) <= rounding
/** Whether the bars lie down. Only then is the axis with a line on the left, and Mermaid spells it this way. */
export const isLying = (svg: string) => svg.includes('<g class="axisl-line">')

/** The bars in a group, in Mermaid's order. */
export const boxesOf = (group: string): Box[] =>
  [...group.matchAll(bar)].map(([, , x, y, width, height]) => ({ x: +x, y: +y, width: +width, height: +height }))

/** The texts in a group, in Mermaid's order. */
export const textsOf = (labels: string): Placed[] =>
  [...labels.matchAll(placedText)].map(([, x, y, words]) => ({ x: +x, y: +y, words }))
