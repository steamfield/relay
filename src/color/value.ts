/** Reads absolute CSS colors and does the arithmetic on their sRGB channels. */
import { namedColor } from './names.js'

const maxLength = 256
const number = /^([+-]?(?:\d*\.)?\d+(?:e[+-]?\d+)?)(%|deg|grad|rad|turn)?$/
const degrees = { deg: 1, grad: 0.9, rad: 180 / Math.PI, turn: 360 }

function channels(hex: string) {
  return [1, 3, 5].map(at => parseInt(hex.slice(at, at + 2), 16))
}

function hex(rgb: number[]) {
  return '#' + rgb.map(c => Math.round(c).toString(16).padStart(2, '0')).join('')
}

function component(token: string, scale: number) {
  const match = number.exec(token)
  if (!match || (match[2] && match[2] !== '%')) return NaN
  const n = Number(match[1])
  if (!Number.isFinite(n)) return NaN
  return Math.max(0, Math.min(1, n / (match[2] ? 100 : scale)))
}

function hue(token: string) {
  const match = number.exec(token)
  if (!match || match[2] === '%') return NaN
  const unit = (match[2] ?? 'deg') as keyof typeof degrees
  const angle = Number(match[1]) * degrees[unit]
  return ((angle % 360) + 360) % 360
}

/** CSS Color 4's HSL to sRGB conversion, with hue in degrees. */
function hsl(angle: number, saturation: number, lightness: number) {
  const amplitude = saturation * Math.min(lightness, 1 - lightness)
  return [0, 8, 4].map(offset => {
    const k = (offset + angle / 30) % 12
    return 255 * (lightness - amplitude * Math.max(-1, Math.min(k - 3, 9 - k, 1)))
  })
}

function functional(name: string, body: string) {
  const legacy = body.includes(',')
  const parts = body.split(legacy ? ',' : '/').map(part => part.trim())
  if (parts.length > (legacy ? 4 : 2)) return
  const alpha = component(parts[legacy ? 3 : 1] ?? '1', 1)
  const values = legacy ? parts.slice(0, 3) : parts[0].split(/\s+/)
  if (values.length !== 3) return
  const [a, b, c] = values
  if (name.startsWith('hsl')) {
    if (legacy && (!b.endsWith('%') || !c.endsWith('%'))) return
    return { rgb: hsl(hue(a), component(b, 100), component(c, 100)), alpha }
  }
  if (legacy && values.some(v => v.endsWith('%') !== a.endsWith('%'))) return
  return { rgb: values.map(v => component(v, 255) * 255), alpha }
}

function parse(color: string) {
  if (color === 'transparent') return { rgb: [0, 0, 0], alpha: 0 }
  if (/^#(?:[a-f0-9]{3,4}|[a-f0-9]{6}|[a-f0-9]{8})$/.test(color)) {
    const full = color.length <= 5 ? color.replace(/[a-f0-9]/g, '$&$&') : color
    return { rgb: channels(full), alpha: full.length === 9 ? parseInt(full.slice(7), 16) / 255 : 1 }
  }
  const fn = /^(rgba?|hsla?)\(([^()]*)\)$/.exec(color)
  if (fn) return functional(fn[1], fn[2])
  const named = namedColor(color)
  if (named) return { rgb: channels(named), alpha: 1 }
}

function blend(a: number[], b: number[], share: number) {
  return hex(a.map((c, i) => c + (b[i] - c) * share))
}

/**
 * Reads hex, RGB, HSL, transparent or a CSS color name as lowercase six-digit hex.
 * @param behind - Opaque background in six-digit hex. Omit to require an opaque color.
 * @returns Undefined for an invalid color or transparency without a background.
 */
export function readColor(written: string, behind?: string): string | undefined {
  if (typeof written !== 'string' || written.length > maxLength) return
  const color = parse(written.trim().toLowerCase())
  if (!color || !color.rgb.every(Number.isFinite) || !Number.isFinite(color.alpha)) return
  if (color.alpha === 1) return hex(color.rgb)
  if (behind) return blend(channels(behind), color.rgb, color.alpha)
}

/** Mixes two colors. A share of 0 is all a, and 1 is all b. */
export function mix(a: string, b: string, share: number): string {
  return blend(channels(a), channels(b), share)
}

/**
 * Moves HSL lightness toward white (positive) or black (negative), keeping the hue.
 * The chroma share controls how much of the original channel spread survives the move.
 */
export function shade(color: string, [lightness, chroma]: readonly [number, number]): string {
  const rgb = channels(color)
  const spread = Math.max(...rgb) - Math.min(...rgb)
  const middle = Math.min(...rgb) + spread / 2
  const target = lightness > 0 ? 255 : 0
  const next = middle + (target - middle) * Math.abs(lightness)
  const room = 2 * Math.min(next, 255 - next)
  const scale = spread ? Math.min(chroma, room / spread) : 0
  return hex(rgb.map(c => next + (c - middle) * scale))
}

function luminance(color: string) {
  const [r, g, b] = channels(color).map(byte => {
    const c = byte / 255
    return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4
  })
  return 0.2126 * r + 0.7152 * g + 0.0722 * b
}

/** Returns the WCAG contrast ratio between two colors, from 1 to 21. */
export function contrast(a: string, b: string): number {
  const x = luminance(a)
  const y = luminance(b)
  return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05)
}
