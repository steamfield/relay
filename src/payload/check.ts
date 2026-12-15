/** Small closed schemas for the data consumed by a precompiled page. */
import { failure, freeze, success, type Result } from '../contract.js'

export class Invalid extends Error {
  constructor(
    readonly location: string,
    reason: string,
  ) {
    super(reason)
  }
}

/** @throws Invalid for a wire value that cannot be trusted. */
export function check(condition: unknown, at: string, reason = 'Invalid prepared value.'): asserts condition {
  if (!condition) throw new Invalid(at, reason)
}

/** Keep failures local to the host figure, including unexpected property access failures. */
export function guarded<T>(operation: () => T): Result<T> {
  try {
    return success(freeze(operation()))
  } catch (cause) {
    const repair = 'Keep the static explanation and rebuild with a compatible Relay compiler.'
    return cause instanceof Invalid
      ? failure('E_PAYLOAD', cause.message, repair, { location: cause.location })
      : failure('E_PAYLOAD', 'Could not read the prepared data.', repair, { location: '$', cause })
  }
}

export type Rule<T> = (raw: unknown, at: string) => T

/** Read plain data without calling arbitrary accessors or serialization hooks. */
function own(input: object, key: string, at: string): unknown {
  const property = Object.getOwnPropertyDescriptor(input, key)
  if (!property) return undefined
  check(property.enumerable && 'value' in property && property.value !== undefined, at)
  return property.value
}

function keys(raw: unknown, at: string): string[] {
  check(raw && typeof raw === 'object' && !Array.isArray(raw), at)
  const proto = Object.getPrototypeOf(raw)
  check(proto === Object.prototype || proto === null, at)
  const names = Object.getOwnPropertyNames(raw)
  check(!Object.getOwnPropertySymbols(raw).length, at)
  return names
}

/** Copy just the permitted wire fields. Reject misspellings and unrecognized extensions. */
export function record<S extends Record<string, Rule<unknown>>>(
  fields: S,
): Rule<{ [K in keyof S]: ReturnType<S[K]> }> {
  return (raw, at) => {
    for (const key of keys(raw, at)) check(Object.hasOwn(fields, key), at, 'Unknown field.')
    const output: Record<string, unknown> = {}
    for (const [key, rule] of Object.entries(fields)) {
      const location = at + '.' + key
      const value = rule(own(raw as object, key, location), location)
      if (value !== undefined) output[key] = value
    }
    return output as { [K in keyof S]: ReturnType<S[K]> }
  }
}

/** Dynamic keys are legal only for the node-keyed checkpoint table. */
export function table<T>(rule: Rule<T>): Rule<Record<string, T>> {
  return (raw, at) => {
    const ids = keys(raw, at)
    check(ids.length > 0 && ids.length <= 24, at)
    return Object.fromEntries(ids.map((key) => [id(key, at), rule(own(raw as object, key, at), at)]))
  }
}

/** Bound arrays before iterating and reject holes and non-JSON properties. */
export function list<T>(rule: Rule<T>, max: number, min = 0): Rule<T[]> {
  return (raw, at) => {
    check(Array.isArray(raw) && raw.length >= min && raw.length <= max, at, 'Invalid array length.')
    check(Reflect.ownKeys(raw).length === raw.length + 1, at)
    return Array.from({ length: raw.length }, (_, index) => {
      const location = at + '[' + index + ']'
      return rule(own(raw, String(index), location), location)
    })
  }
}

/** Allow omission only on an explicitly optional field. */
export const optional =
  <T>(rule: Rule<T>): Rule<T | undefined> =>
  (raw, at) =>
    raw === undefined ? undefined : rule(raw, at)
/** Null is an explicit value, such as releasing a resource. */
export const nullable =
  <T>(rule: Rule<T>): Rule<T | null> =>
  (raw, at) =>
    raw === null ? null : rule(raw, at)
/** Match primitive discriminants by value and type. */
export function oneOf<const T extends string | number | boolean>(...choices: T[]): Rule<T> {
  return (raw, at) => {
    check(choices.includes(raw as T), at, 'Unsupported value or version.')
    return raw as T
  }
}

/** Coordinates may be fractional. Timing and counts use whole numbers. */
export function number(min: number, max: number, integer = true): Rule<number> {
  return (raw, at) => {
    check(typeof raw === 'number' && Number.isFinite(raw) && raw >= min && raw <= max, at)
    check(!integer || Number.isInteger(raw), at)
    return raw
  }
}

/** Check plain single-line Unicode by code point before copying. */
export function text(max: number, empty = false): Rule<string> {
  return (raw, at) => {
    check(typeof raw === 'string' && raw.length <= max * 2 && raw.isWellFormed(), at)
    check((empty || raw.trim()) && !/[\x00-\x1f\x7f]/.test(raw) && [...raw].length <= max, at)
    return raw
  }
}

/** Local names contain no separators, so route and path keys remain unambiguous. */
export const id: Rule<string> = (raw, at) => {
  check(typeof raw === 'string' && raw.length <= 32768 && /^[A-Za-z]\w*$/.test(raw), at)
  return raw
}

/** A view path consists solely of dot-separated local names. */
export const path: Rule<string> = (raw, at) => {
  check(typeof raw === 'string' && raw.length <= 32768 && /^[A-Za-z]\w*(?:\.[A-Za-z]\w*)*$/.test(raw), at)
  return raw
}

/** @throws Invalid if more than one entry would bind the same target. */
export function unique(ids: string[], at: string): Set<string> {
  const result = new Set(ids)
  check(result.size === ids.length, at, 'Duplicate target.')
  return result
}

/** @throws Invalid when two tables disagree on membership. */
export function same(ids: string[], target: Set<string>, at: string) {
  const actual = unique(ids, at)
  check(target.size === actual.size && ids.every((id) => target.has(id)), at, 'Mismatched targets.')
}
