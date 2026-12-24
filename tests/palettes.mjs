/** Palettes for tests that have to tell a team's colors from Relay's. */
import { dark, light } from '../dist/render/ink.js'

const plates = Object.keys(light).slice(Object.keys(light).indexOf('plate'))
const hex = (n) => '#' + n.toString(16).padStart(6, '0')

/** Every token in both modes has a color no other token has, and none is Relay's. Plates are the same in both. */
export const strange = {
  light: Object.fromEntries(Object.keys(light).map((token, i) => [token, hex(0x40c000 + i * 0x101)])),
  dark: Object.fromEntries(
    Object.keys(light).map((token, i) => [token, hex((plates.includes(token) ? 0x40c000 : 0xc04000) + i * 0x101)]),
  ),
}
/** A team's own colors, chosen to be read. `strange` is made to be told apart, and nobody could look at it. */
export const team = {
  light: {
    paper: '#fffaf0', ink: '#2b1a10', line: '#8a6a50', action: '#a0361a',
    store: '#ffd38a', later: '#d9b8ff', gateway: '#1f5f4a',
  },
  dark: {
    paper: '#1c1410', ink: '#fbeee0', line: '#b89a80', action: '#ffb38a',
    store: '#7a4a10', later: '#5a3a80', gateway: '#7fd6b4',
  },
}
/** Every color Relay ships. */
export const relays = new Set([...Object.values(light), ...Object.values(dark)])
export { dark, light, plates }

/** `rgb(1, 2, 3)` as `#010203`. Returns undefined for a see-through color. */
export function toHex(computed) {
  const [r, g, b, a = 1] = computed.match(/[\d.]+/g)?.map(Number) ?? []
  return b === undefined || a === 0 ? undefined : hex(r * 65536 + g * 256 + b)
}

/** WCAG's own formula, so a mistake in Relay's can't hide here. */
export function ratio(a, b) {
  const [high, low] = [a, b]
    .map((color) => {
      const [r, g, b] = [1, 3, 5]
        .map((at) => parseInt(color.slice(at, at + 2), 16) / 255)
        .map((c) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4))
      return 0.2126 * r + 0.7152 * g + 0.0722 * b
    })
    .sort((x, y) => y - x)
  return (high + 0.05) / (low + 0.05)
}
