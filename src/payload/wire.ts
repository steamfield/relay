/** Limit the transport before JSON parsing, then validate before exposing a value. */
import { check, guarded, Invalid, type Rule } from './check.js'

const limit = 2 * 1024 * 1024
const encoder = new TextEncoder()

function bounded(raw: unknown): string {
  check(
    typeof raw === 'string' && raw.length <= limit && encoder.encode(raw).length <= limit,
    '$',
    'Expected at most 2 MiB of JSON.',
  )
  return raw
}

/** Escape raw-text HTML terminators without relying on HTML entity decoding. */
export function encode<T>(rule: Rule<T>, input: unknown, compact: (value: T) => unknown) {
  return guarded(() => {
    const value = compact(rule(input, '$'))
    let remaining = limit
    const json = JSON.stringify(value, (key, field) => {
      remaining -= key.length + (typeof field === 'string' ? field.length : 1)
      check(remaining >= 0, '$', 'Expected at most 2 MiB of JSON.')
      return field
    })
    return bounded(json.replace(/[<>&\u2028\u2029]/g, (c) => '\\u' + c.charCodeAt(0).toString(16).padStart(4, '0')))
  })
}

/** Validate transport bytes, syntax and structure before releasing a record. */
export function decode<T>(rule: Rule<T>, input: unknown) {
  return guarded(() => {
    const text = bounded(input)
    let data: unknown
    try {
      data = JSON.parse(text)
    } catch (cause) {
      if (!(cause instanceof SyntaxError)) throw cause
      throw new Invalid('$', 'Malformed JSON.')
    }
    return rule(data, '$')
  })
}
