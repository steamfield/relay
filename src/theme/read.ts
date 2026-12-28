/** Reads the `theme` a host sets and puts its colors under the host's own. */
import type { HostColors } from '../color/author.js'
import { finish, type Colors } from '../color/roles.js'
import { failure, success, type Diagnostic, type Result } from '../contract.js'
import { readOptions } from '../read-options.js'
import { lookValues } from './look.js'
import type { OwnTheme } from './own.js'
import { themes, type ThemeName } from './themes.js'

/** Names the option even for hosts like remark that only show the message and repair. */
export function invalidTheme(theme?: unknown) {
  const mode = theme === 'dark' || theme === 'light' || theme === 'auto'
  const unknown = typeof theme === 'string'
    ? `Unknown theme ${JSON.stringify(theme.slice(0, 80))}.`
    : 'Expected a theme name or a plain object with a from field.'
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

const choices = ['corners', 'line', 'links', 'font'] as const
const fields: (keyof OwnTheme)[] = ['from', ...choices, 'colors']
const known = (name: unknown): name is ThemeName => typeof name === 'string' && Object.hasOwn(themes, name)

function invalidField(key: string) {
  const location = 'theme.' + key
  const repair = key === 'print' || key === 'paper'
    ? 'Choose another theme in theme.from to change the ' + key + '.'
    : 'Use plain values for ' + fields.join(', ') + '.'
  return failure('E_INPUT', `Cannot use ${location}.`, repair, { location })
}

/** Locate an unknown field or accessor without asking it for its value. */
function refusedObject(input: object, issue: Diagnostic) {
  const unreadable = (cause: unknown) =>
    failure('E_INPUT', 'Cannot read theme.', 'Pass plain data.', { location: 'theme', cause })
  if ('cause' in issue) return unreadable(issue.cause)
  try {
    if (![null, Object.prototype].includes(Object.getPrototypeOf(input))) return invalidTheme()
    for (const key of Reflect.ownKeys(input)) {
      const field = Object.getOwnPropertyDescriptor(input, key)
      if (!fields.includes(key as keyof OwnTheme) || !field || !('value' in field)) return invalidField(String(key))
    }
  } catch (cause) {
    return unreadable(cause)
  }
  return invalidTheme()
}

function ownTheme(input: unknown): Result<OwnTheme> {
  if (!input || typeof input !== 'object') return invalidTheme(input)
  const read = readOptions(input as OwnTheme, fields)
  if (!read.ok) return refusedObject(input, read.diagnostics[0])
  const theme = read.value
  if (!known(theme.from))
    return failure('E_INPUT', 'Expected a theme name in theme.from.',
      'Choose one of ' + Object.keys(themes).join(', ') + '.', { location: 'theme.from' })
  for (const key of choices) {
    const values: readonly string[] = lookValues[key]
    // An optional field set to undefined is one that's left out.
    if (theme[key] === undefined) delete theme[key]
    if (!Object.hasOwn(theme, key) || values.includes(theme[key]!)) continue
    const location = 'theme.' + key
    const why = key === 'font'
      ? 'Relay measures text before it draws, so it cannot use a font of your own. ' : ''
    return failure('E_INPUT', `Invalid value for ${location}.`, why + 'Choose one of ' + values.join(', ') + '.',
      { location })
  }
  return read
}

/** Resolves a host's look and checks contrast once, against the colors it will draw. */
export function readTheme(theme: unknown, colors: Colors = {}): Result<HostColors & { warnings: Diagnostic[] }> {
  if (theme === undefined) return finish(colors)
  const read = known(theme) ? success<OwnTheme>({ from: theme }) : ownTheme(theme)
  if (!read.ok) return read
  const { from, colors: own, ...changes } = read.value
  const preset = themes[from]
  const standard = from === 'switchboard'
  const checked = finish(colors, standard ? undefined : preset.colors, own)
  if (!checked.ok) return checked
  const { custom, ...paint } = checked.value
  const look = { ...preset.look, ...changes }
  const unchanged = standard && !custom && choices.every(key => look[key] === preset.look[key])
  return success({ ...paint, look: unchanged ? null : look })
}
