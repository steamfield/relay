/** What a caller may set, checked without loading a parser, so a page can check it before it compiles. */
import type { Colors } from '../color/roles.js'
import type { Look, Theme } from '../theme/index.js'
import { invalidTheme, readTheme } from '../theme/read.js'
import type { Palette } from '../color/ink.js'
import { failure, freeze, success, type Diagnostic, type Result, type Shade } from '../contract.js'
import type { Host } from '../markdown/index.js'

/** The column a site gets unless it says otherwise. */
export const DEFAULT_WIDTH = 1088

export interface ValidationOptions {
  instanceId?: string
  /** Reads ordinary Mermaid fences too. With `'warn'`, a problem in one of them is only a warning. */
  plain?: boolean | 'warn'
  host?: Host
}
export interface PublishOptions extends ValidationOptions {
  theme?: Theme
  colors?: Colors
  strict?: boolean
  mode?: 'auto' | 'light' | 'dark'
  /** Column width in pixels that the wide drawing is composed for. 1088 by default. */
  width?: number
  signal?: AbortSignal
}

/** Settings ready to pass to every drawing in a publication. */
export type CheckedOptions = Omit<PublishOptions, 'colors' | 'theme'> & {
  look?: Look | null
  palette?: Palette
  swatches?: Record<string, Shade>
  warnings: Diagnostic[]
}

/** Keep untrusted option getters out of both validation and rendering. */
export function options(input: unknown, publish = false): Result<CheckedOptions> {
  const invalid = (message: string, repair: string) => failure('E_INPUT', message, repair)
  try {
    if (
      !input ||
      typeof input !== 'object' ||
      ![Object.prototype, null].includes(Object.getPrototypeOf(input))
    )
      return invalid('Invalid document options.', 'Pass a plain object.')
    const keys = ['instanceId', 'host', 'plain']
    if (publish) keys.push('theme', 'colors', 'signal', 'mode', 'strict', 'width')
    const copy = Object.create(null)
    for (const key of Reflect.ownKeys(input)) {
      const item = Object.getOwnPropertyDescriptor(input, key)
      if (publish && key === 'theme' && (!item || !('value' in item))) return invalidTheme()
      if (typeof key !== 'string' || !keys.includes(key) || !item || !('value' in item))
        return invalid(
          'Unknown or computed option.',
          'Use plain data properties for ' + keys.join(', ') + '.',
        )
      copy[key] = item.value
    }
    const { instanceId, host, plain, strict, signal, mode, width } = copy
    if (
      instanceId !== undefined &&
      (typeof instanceId !== 'string' || !/^[A-Za-z][\w-]{0,89}$/.test(instanceId))
    )
      return invalid(
        'Invalid document ID.',
        'Start with a letter. Use up to 90 letters, digits, hyphens or underscores.',
      )
    if (host !== undefined && host !== 'remark' && host !== 'markdown-it')
      return invalid('Unknown Markdown host.', 'Choose remark or markdown-it.')
    if (strict !== undefined && typeof strict !== 'boolean')
      return invalid('Invalid selection or build policy.', 'Use true or false for each flag.')
    if (plain !== undefined && plain !== 'warn' && typeof plain !== 'boolean')
      return invalid('Invalid selection or build policy.', "Use true, false or 'warn' for plain.")
    if (signal !== undefined) {
      if (!(signal instanceof AbortSignal) || Object.hasOwn(signal, 'aborted'))
        return invalid('Invalid cancellation signal.', 'Pass an AbortController signal.')
      // Reject forged objects before scheduling a layout.
      Object.getOwnPropertyDescriptor(AbortSignal.prototype, 'aborted')!.get!.call(signal)
    }
    if (mode !== undefined && !['dark', 'light', 'auto'].includes(mode))
      return invalid('Unknown figure mode.', 'Use dark, light or auto.')
    if (width !== undefined && (!Number.isInteger(width) || width < 480 || width > 1088))
      return invalid('Invalid column width.', 'Use a whole number of pixels from 480 to 1088.')
    const { theme, colors, ...settings } = copy
    if (colors === undefined && theme === undefined)
      return success({ ...settings, warnings: [] })
    const checked = readTheme(theme, colors)
    if (checked.ok && checked.value.look === null && colors === undefined)
      return success({ ...settings, warnings: [] })
    return checked.ok ? success({ ...settings, ...freeze(checked.value) }) : checked
  } catch (cause) {
    return failure('E_INPUT', 'Cannot read document options.', 'Pass a plain data object.', { cause })
  }
}
