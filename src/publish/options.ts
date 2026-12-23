/** What a caller may set, checked without loading a parser, so a page can check it before it compiles. */
import { failure, success, type Result } from '../contract.js'
import type { Host } from '../markdown/index.js'

/** The column a site gets unless it says otherwise. */
export const DEFAULT_WIDTH = 1088

export interface ValidationOptions {
  instanceId?: string
  plainFlowcharts?: boolean
  host?: Host
}
export interface PublishOptions extends ValidationOptions {
  strict?: boolean
  theme?: 'auto' | 'light' | 'dark'
  /** Column width in pixels that the wide drawing is composed for. 1088 by default. */
  width?: number
  signal?: AbortSignal
}

/** Keep untrusted option getters out of both validation and rendering. */
export function options(input: unknown, publish = false): Result<PublishOptions> {
  const invalid = (message: string, repair: string) => failure('E_INPUT', message, repair)
  try {
    if (
      !input ||
      typeof input !== 'object' ||
      ![Object.prototype, null].includes(Object.getPrototypeOf(input))
    )
      return invalid('Invalid document options.', 'Pass a plain object.')
    const keys = ['instanceId', 'host', 'plainFlowcharts']
    if (publish) keys.push('signal', 'theme', 'strict', 'width')
    const copy = Object.create(null)
    for (const key of Reflect.ownKeys(input)) {
      const item = Object.getOwnPropertyDescriptor(input, key)
      if (typeof key !== 'string' || !keys.includes(key) || !item || !('value' in item))
        return invalid(
          'Unknown or computed option.',
          'Use plain data properties for ' + keys.join(', ') + '.',
        )
      copy[key] = item.value
    }
    const { instanceId, host, plainFlowcharts, strict, signal, theme, width } = copy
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
    if ([plainFlowcharts, strict].some((item) => item !== undefined && typeof item !== 'boolean'))
      return invalid('Invalid selection or build policy.', 'Use true or false for each flag.')
    if (signal !== undefined) {
      if (!(signal instanceof AbortSignal) || Object.hasOwn(signal, 'aborted'))
        return invalid('Invalid cancellation signal.', 'Pass an AbortController signal.')
      // Reject forged objects before scheduling a layout.
      Object.getOwnPropertyDescriptor(AbortSignal.prototype, 'aborted')!.get!.call(signal)
    }
    if (theme !== undefined && !['dark', 'light', 'auto'].includes(theme))
      return invalid('Unknown figure theme.', 'Use dark, light or auto.')
    if (width !== undefined && (!Number.isInteger(width) || width < 480 || width > 1088))
      return invalid('Invalid column width.', 'Use a whole number of pixels from 480 to 1088.')
    return success(copy)
  } catch (cause) {
    return failure('E_INPUT', 'Cannot read document options.', 'Pass a plain data object.', { cause })
  }
}
