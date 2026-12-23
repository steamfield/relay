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
/** Every color Relay ships. */
export const relays = new Set([...Object.values(light), ...Object.values(dark)])
export { dark, light, plates }

/** `rgb(1, 2, 3)` as `#010203`. Returns undefined for a see-through color. */
export function toHex(computed) {
  const [r, g, b, a = 1] = computed.match(/[\d.]+/g)?.map(Number) ?? []
  return b === undefined || a === 0 ? undefined : hex(r * 65536 + g * 256 + b)
}
