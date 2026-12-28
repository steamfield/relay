/** Checks a team's color options and reports the pairs that are hard to read. */
import { failure, success, type Diagnostic, type Result, type Shade } from '../contract.js'
import { dark, light, type Ink, type Palette } from './ink.js'
import { readOptions } from '../read-options.js'
import { derive, plates, textRatio, lineRatio } from './derive.js'
import { contrast, readColor } from './value.js'

const roles = [
  'paper', 'ink', 'line', 'action', 'store', 'later', 'gateway', 'waiting', 'done', 'failed',
] as const
/** A color a team can set. The rest of the palette follows from these. */
export type Role = typeof roles[number]
type Overrides = Partial<Record<Role, string>>
/** A team's colors, as CSS colors. Relay's own fill in whatever is left out. */
export interface Colors {
  light?: Overrides
  dark?: Overrides
  /** Named colors for authors. `api:::broken` uses the one called `broken`. */
  swatches?: Record<string, Shade>
}

/** The named colors every diagram has, unless a team or an author gives the name another one. */
export const ownSwatches: Record<string, Shade> = Object.freeze({
  red: Object.freeze({ light: '#f4a6a0', dark: '#f4a6a0' }),
  green: Object.freeze({ light: '#c9e08f', dark: '#c9e08f' }),
})

function describe(input: unknown): string {
  if (typeof input === 'string') return JSON.stringify(input.length > 80 ? input.slice(0, 80) + '…' : input)
  if (input === null) return 'null'
  if (typeof input === 'object' || typeof input === 'function') return typeof input
  return String(input)
}

function options<T extends object>(input: T, path: string, allowed: (keyof T)[]): Result<T> {
  const read = readOptions(input, allowed)
  if (read.ok) return read
  const repair = 'Use a plain object with values for ' + allowed.map(String).join(', ') + '.'
  if ('cause' in read.diagnostics[0])
    return failure('E_INPUT', `Cannot read ${path}.`, repair, { location: path, cause: read.diagnostics[0].cause })
  // readOptions gives a generic render error. Locate the refused field without running a getter.
  try {
    if (input && typeof input === 'object') {
      for (const key of Reflect.ownKeys(input)) {
        const field = Object.getOwnPropertyDescriptor(input, key)
        if (field && 'value' in field && allowed.includes(key as keyof T)) continue
        const written = field && 'value' in field ? describe(field.value) : 'an accessor'
        const location = path + '.' + String(key)
        return failure('E_INPUT', `Invalid option ${location} with ${written}.`, repair, { location })
      }
    }
  } catch (cause) {
    return failure('E_INPUT', `Cannot read ${path}.`, repair, { location: path, cause })
  }
  return failure('E_INPUT', `Invalid ${path} value ${describe(input)}.`, repair, { location: path })
}

function overrides(input: Overrides = {}, mode: keyof Palette, base: Overrides = {}): Result<Overrides> {
  const read = options(input, 'colors.' + mode, [...roles])
  if (!read.ok) return read
  const parsed: Overrides = {}
  // Paper comes first even when the caller listed it last.
  for (const role of roles) {
    if (!Object.hasOwn(read.value, role)) continue
    const written = read.value[role]!
    const paper = parsed.paper ?? base.paper ?? (mode === 'light' ? light : dark).paper
    const color = readColor(written, role === 'paper' ? undefined : paper)
    if (!color) return failure(
      'E_INPUT',
      `Invalid color for ${mode}.${role} ${describe(written)}.`,
      role === 'paper' ? 'Use an opaque color for paper.' : 'Use hex, RGB, HSL or a CSS color name.',
      { location: `colors.${mode}.${role}` },
    )
    parsed[role] = color
  }
  return success(parsed)
}

/** Checks both page colors against their own paper, just as for the team's roles. */
function swatch(input: Shade, path: string, palette: Palette): Result<Shade> {
  const read = options(input, path, ['light', 'dark'])
  if (!read.ok) return read
  const checked: Shade = { light: '', dark: '' }
  for (const mode of ['light', 'dark'] as const) {
    const color = readColor(read.value[mode], palette[mode].paper)
    if (!color) {
      const location = path + '.' + mode
      return failure('E_INPUT', 'Invalid color for ' + location + '.', 'Set both light and dark colors.', { location })
    }
    checked[mode] = color
  }
  return success(checked)
}

function namedColors(input: Colors['swatches'], palette: Palette): Result<Record<string, Shade>> {
  if (input === undefined) return success(ownSwatches)
  const location = 'colors.swatches'
  const repair = 'Use up to 24 names, each with a light and a dark color.'
  if (!input || typeof input !== 'object') return failure('E_INPUT', 'Invalid swatches.', repair, { location })
  try {
    const names = Reflect.ownKeys(input)
    if (names.length > 24) return failure('E_INPUT', 'Too many swatches.', repair, { location })
    const allowed = names.filter((name): name is string =>
      typeof name === 'string' && !!name.trim() && !['__proto__', 'constructor', 'prototype'].includes(name),
    )
    const read = options(input, location, allowed)
    if (!read.ok) return read
    const swatches = { ...ownSwatches }
    for (const [name, value] of Object.entries(read.value)) {
      const shade = swatch(value, location + '.' + name, palette)
      if (!shade.ok) return shade
      swatches[name] = shade.value
    }
    return success(swatches)
  } catch (cause) {
    return failure('E_INPUT', 'Cannot read swatches.', repair, { location, cause })
  }
}

function checkContrast(mode: keyof Palette, colors: Ink): Diagnostic[] {
  const warnings: Diagnostic[] = []
  for (const role of ['ink', 'action', 'done', 'failed', 'line'] as const) {
    const ratio = contrast(colors[role], colors.paper)
    const minimum = role === 'line' ? lineRatio : textRatio
    if (ratio >= minimum) continue
    warnings.push({
      code: 'W_CONTRAST', severity: 'warning',
      message: `In ${mode} mode, ${role} ${colors[role]} on paper ${colors.paper} ` +
        `has ${ratio.toFixed(1)}:1 contrast.`,
      repair: `Choose colors with at least ${minimum}:1 contrast.`,
      location: `colors.${mode}.${role}`,
    })
  }
  return warnings
}

/**
 * Returns every color a drawing needs, with a warning for each pair that's hard to read.
 * An unknown role or a color Relay can't use is an E_INPUT error that names both.
 *
 * @param theme - The colors of a theme, for the roles the team leaves out.
 */
export function finish(colors: Colors, theme?: Colors): Result<{
  palette: Palette
  /** Relay's own named colors, with the team's in place of any it shares a name with. */
  swatches: Record<string, Shade>
  warnings: Diagnostic[]
}> {
  const read = options(colors === undefined ? {} : colors, 'colors', ['light', 'dark', 'swatches'])
  if (!read.ok) return read
  const day = overrides(read.value.light, 'light', theme?.light)
  if (!day.ok) return day
  const night = overrides(read.value.dark, 'dark', theme?.dark)
  if (!night.ok) return night
  const set = { light: { ...theme?.light, ...day.value }, dark: { ...theme?.dark, ...night.value } }
  const palette = {
    light: derive('light', set.light),
    dark: derive('dark', set.dark),
  }
  const swatches = namedColors(read.value.swatches, palette)
  if (!swatches.ok) return swatches
  const hasLight = Object.keys(day.value).length > 0
  const hasDark = Object.keys(night.value).length > 0
  const shared = plates(palette.light, set.light)
  Object.assign(palette.light, shared)
  if (hasDark || theme) Object.assign(palette.dark, shared)
  const warnings = [...checkContrast('light', palette.light), ...checkContrast('dark', palette.dark)]
  const { waiting } = set.dark
  if (waiting && waiting !== palette.light.waiting)
    warnings.push({
      code: 'W_COLORS', severity: 'warning',
      message: `Waiting parts are ${palette.light.waiting} in both modes, so dark.waiting ${waiting} ` +
        'only colors words and marks on the page.',
      repair: 'Set light.waiting to change the parts.',
      location: 'colors.dark.waiting',
    })
  if (hasLight !== hasDark) {
    const missing = hasLight ? 'dark' : 'light'
    const names = Object.keys(hasLight ? day.value : night.value).join(', ')
    warnings.push({
      code: 'W_COLORS', severity: 'warning',
      message: `No ${missing} colors were set for ${names}. ${theme ? 'The theme' : 'Relay'} uses its own colors in ${missing} mode.`,
      repair: `Set colors.${missing} for these roles.`,
      location: 'colors.' + missing,
    })
  }
  return success({ palette, swatches: swatches.value, warnings })
}
