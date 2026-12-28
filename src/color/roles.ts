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

interface ModeColors {
  site: Overrides
  own: Overrides
  set: Overrides
  /** Whether a color of the own theme differs from its preset's. */
  changed: boolean
}

function overrides(
  mode: keyof Palette, site: Overrides = {}, own: Overrides = {}, base: Overrides = {},
): Result<ModeColors> {
  const host = options(site, 'colors.' + mode, [...roles])
  if (!host.ok) return host
  const theme = options(own, 'theme.colors.' + mode, [...roles])
  if (!theme.ok) return theme
  const parsed: ModeColors = { site: {}, own: {}, set: { ...base }, changed: false }
  const defaults = mode === 'light' ? light : dark
  // Resolve both papers first. Translucent colors in either layer go over the paper that's drawn.
  for (const role of roles) {
    for (const [layer, source] of [['own', theme.value], ['site', host.value]] as const) {
      if (!Object.hasOwn(source, role)) continue
      const written = source[role]!
      const paper = parsed.set.paper ?? defaults.paper
      const color = readColor(written, role === 'paper' ? undefined : paper)
      if (!color) {
        const location = (layer === 'own' ? 'theme.colors.' : 'colors.') + mode + '.' + role
        return failure('E_INPUT', `Invalid color for ${location} ${describe(written)}.`,
          role === 'paper' ? 'Use an opaque color for paper.' : 'Use hex, RGB, HSL or a CSS color name.',
          { location })
      }
      parsed[layer][role] = color
      // Repeating the preset's own color changes nothing, so nothing is worked out from it again.
      if (layer === 'own' && color === (base[role] ?? defaults[role])) continue
      if (layer === 'own') parsed.changed = true
      parsed.set[role] = color
    }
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

function namedColors(
  input: Colors['swatches'], palette: Palette, location: string, base: Record<string, Shade>,
): Result<Record<string, Shade>> {
  if (input === undefined) return success(base)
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
    let swatches = base
    for (const [name, value] of Object.entries(read.value)) {
      const shade = swatch(value, location + '.' + name, palette)
      if (!shade.ok) return shade
      const before = base[name]
      if (before?.light === shade.value.light && before.dark === shade.value.dark) continue
      if (swatches === base) swatches = { ...base }
      swatches[name] = shade.value
    }
    return success(swatches)
  } catch (cause) {
    return failure('E_INPUT', 'Cannot read swatches.', repair, { location, cause })
  }
}

function locationOf(mode: keyof Palette, role: Role, { site, own }: ModeColors) {
  const field = site[role] || own[role] ? role : 'paper'
  const path = !site[field] && own[field] ? 'theme.colors' : 'colors'
  return `${path}.${mode}.${field}`
}

function checkContrast(mode: keyof Palette, colors: Ink, sources: ModeColors): Diagnostic[] {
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
      location: locationOf(mode, role, sources),
    })
  }
  return warnings
}

function missingMode(path: string, day: Overrides, night: Overrides, themed: boolean): Diagnostic[] {
  const hasLight = Object.keys(day).length > 0
  if (hasLight === (Object.keys(night).length > 0)) return []
  const missing = hasLight ? 'dark' : 'light'
  const names = Object.keys(hasLight ? day : night).join(', ')
  return [{
    code: 'W_COLORS', severity: 'warning',
    message: `No ${missing} colors were set for ${names}. ` +
      `${themed ? 'The theme' : 'Relay'} uses its own colors in ${missing} mode.`,
    repair: `Set ${path}.${missing} for these roles.`,
    location: path + '.' + missing,
  }]
}

function warningsFor(palette: Palette, day: ModeColors, night: ModeColors, themed: boolean) {
  const warnings = [...checkContrast('light', palette.light, day), ...checkContrast('dark', palette.dark, night)]
  const { waiting } = night.set
  if (waiting && waiting !== palette.light.waiting)
    warnings.push({
      code: 'W_COLORS', severity: 'warning',
      message: `Waiting parts are ${palette.light.waiting} in both modes, so dark.waiting ${waiting} ` +
        'only colors words and marks on the page.',
      repair: 'Set light.waiting to change the parts.',
      location: locationOf('dark', 'waiting', night),
    })
  return warnings.concat(missingMode('theme.colors', day.own, night.own, themed),
    missingMode('colors', day.site, night.site, themed))
}

/** Checks each layer of colors, then checks contrast once against the finished drawing. */
export function finish(colors: Colors = {}, preset?: Colors, own: Colors = {}): Result<{
  palette: Palette
  swatches: Record<string, Shade>
  warnings: Diagnostic[]
  /** A change to the preset's colors also gives Switchboard an explicit look. */
  custom?: boolean
}> {
  const site = options(colors, 'colors', ['light', 'dark', 'swatches'])
  if (!site.ok) return site
  const theme = options(own, 'theme.colors', ['light', 'dark', 'swatches'])
  if (!theme.ok) return theme
  const day = overrides('light', site.value.light, theme.value.light, preset?.light)
  if (!day.ok) return day
  const night = overrides('dark', site.value.dark, theme.value.dark, preset?.dark)
  if (!night.ok) return night
  const palette = { light: derive('light', day.value.set), dark: derive('dark', night.value.set) }
  const shared = plates(palette.light, day.value.set)
  Object.assign(palette.light, shared)
  const named = namedColors(theme.value.swatches, palette, 'theme.colors.swatches', preset?.swatches ?? ownSwatches)
  if (!named.ok) return named
  const swatches = namedColors(site.value.swatches, palette, 'colors.swatches', named.value)
  if (!swatches.ok) return swatches
  const custom = day.value.changed || night.value.changed || named.value !== ownSwatches
  if (preset || custom || Object.keys(night.value.site).length) Object.assign(palette.dark, shared)
  const warnings = warningsFor(palette, day.value, night.value, !!preset || custom)
  return success({ palette, swatches: swatches.value, warnings, ...(custom && { custom }) })
}
