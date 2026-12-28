/** Reads the `theme` a host sets and puts its colors under the host's own. */
import type { HostColors } from '../color/author.js'
import { finish, type Colors } from '../color/roles.js'
import { failure, success, type Diagnostic, type Result } from '../contract.js'
import { readOptions } from '../read-options.js'
import { themes, type ThemeName } from './themes.js'

/** Names the option even for hosts like remark that only show the message and repair. */
export function invalidTheme(theme?: unknown) {
  const mode = theme === 'dark' || theme === 'light' || theme === 'auto'
  const unknown = typeof theme === 'string' ? `Unknown theme ${JSON.stringify(theme.slice(0, 80))}.` : 'Expected a theme name.'
  const message = mode ? `The theme option no longer sets ${theme} mode.` : unknown
  const repair = (mode ? `Set mode to "${theme}". ` : '') + 'Choose one of ' + Object.keys(themes).join(', ') + '.'
  return failure('E_INPUT', message, repair, { location: 'theme' })
}

/** Reads drawing options, locating a computed theme without calling its getter. */
export function drawingOptions<T extends object>(input: T, keys: (keyof T)[]): Result<T> {
  const read = readOptions(input, keys)
  if (read.ok || !input || typeof input !== 'object') return read
  try {
    const theme = Object.getOwnPropertyDescriptor(input, 'theme')
    return theme && !('value' in theme) ? invalidTheme() : read
  } catch (cause) {
    return failure('E_INPUT', 'Cannot read theme.', 'Pass plain data.', { location: 'theme', cause })
  }
}

/** Resolves a host's look and checks contrast once, against the colors it will draw. */
export function readTheme(theme: unknown, colors: Colors = {}): Result<HostColors & { warnings: Diagnostic[] }> {
  if (theme === undefined) return finish(colors)
  if (typeof theme !== 'string' || !Object.hasOwn(themes, theme)) return invalidTheme(theme)
  const chosen = themes[theme as ThemeName]
  const look = theme === 'switchboard' ? null : chosen.look
  const checked = finish(colors, look ? chosen.colors : undefined)
  return checked.ok ? success({ ...checked.value, look }) : checked
}
