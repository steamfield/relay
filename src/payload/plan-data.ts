/**
 * Reads what a page's script needs about a plan. It imports no value, because the page loads it on its own and
 * the bundler would split the first download around anything the two share.
 */
import type { PlanData } from '../contract.js'

const limit = 2 * 1024 * 1024
const maxId = 32768
const maxName = 80

// The writer also takes objects from callers. Reject accessors and serialization hooks before reading a field.
function own(value: object, key: string) {
  const field = Object.getOwnPropertyDescriptor(value, key)
  return field?.enumerable && field.value !== undefined
}

function fields(value: unknown, names: string[]): value is Record<string, unknown> {
  return !!value && typeof value === 'object' && Object.getPrototypeOf(value) === Object.prototype &&
    Reflect.ownKeys(value).every((key) => typeof key === 'string' && names.includes(key) && own(value, key))
}

function list(value: unknown, max: number): value is unknown[] {
  if (!Array.isArray(value) || value.length > max || Object.getPrototypeOf(value) !== Array.prototype ||
    Reflect.ownKeys(value).length !== value.length + 1) return false
  for (let i = 0; i < value.length; i++) if (!own(value, String(i))) return false
  return true
}

const words = (value: unknown) =>
  typeof value === 'string' && value.length <= 2 * maxName && !!value.trim() && value.isWellFormed() &&
  [...value].length <= maxName &&
  !/[\x00-\x1f\x7f]/.test(value)

const id = (value: unknown): value is string =>
  typeof value === 'string' && !!value && value.length <= maxId && value.isWellFormed() && !/\p{Cc}/u.test(value)

// Match the spelling in paths.ts, including an escaped dot within an ID.
function path(value: unknown): value is string {
  if (typeof value !== 'string' || value.length > 3 * maxId) return false
  try {
    return value.split('.').every((part) => {
      const name = decodeURIComponent(part)
      if (!id(name)) return false
      const escaped = encodeURIComponent(name).replace(/[.!~*'()]/g, (c) =>
        '%' + c.charCodeAt(0).toString(16).toUpperCase())
      return escaped === part
    })
  } catch (cause) {
    if (cause instanceof URIError) return false
    throw cause
  }
}

function day(value: unknown): value is string {
  if (typeof value !== 'string' || !/^\d{4}-\d\d-\d\d(T\d\d:\d\d:\d\d\.\d{3})?$/.test(value)) return false
  const time = Date.parse(value.length === 10 ? value : value + 'Z')
  return Number.isFinite(time) && new Date(time).toISOString().slice(0, value.length) === value
}

function edges(value: unknown) {
  if (!list(value, 2) || value.length !== 2) return false
  const [left, right] = value
  return typeof left === 'number' && typeof right === 'number' && left >= 0 && left < right && right <= 65536
}

function today(value: unknown) {
  if (!fields(value, ['first', 'last', 'wide', 'compact'])) return false
  const { first, last, wide, compact } = value
  return day(first) && day(last) && first.length === last.length && first < last && edges(wide) && edges(compact)
}

function task(value: unknown, ids: Set<string>) {
  if (!fields(value, ['id', 'name', 'when', 'view', 'parts', 'place', 'paths'])) return false
  if (!id(value.id) || ids.has(value.id)) return false
  ids.add(value.id)
  const { name, when, view, parts, place, paths } = value
  if (!words(name) || !words(when) || !path(view) || !list(parts, 6) || !list(paths, 6)) return false
  if (place === undefined ? !parts.length : !words(place)) return false
  const partIds = new Set<string>()
  for (const part of parts) {
    if (!fields(part, ['id', 'name']) || !id(part.id) || !words(part.name) || partIds.has(part.id)) return false
    partIds.add(part.id)
  }
  if (!paths.length || new Set(paths).size !== paths.length) return false
  const below = new Set<string>()
  for (const target of paths) {
    if (!path(target) || (target !== view && !target.startsWith(view + '.'))) return false
    if (target !== view) below.add(decodeURIComponent(target.slice(view.length + 1).split('.')[0]))
  }
  return below.size === partIds.size && [...below].every((part) => partIds.has(part))
}

/** Checks a plan's script data before writing it or using it on a page. */
export function isPlanData(value: unknown): value is PlanData {
  if (!fields(value, ['version', 'path', 'title', 'today', 'tasks'])) return false
  if (value.version !== 1 || !path(value.path) || (value.title !== '' && !words(value.title))) return false
  if (value.today !== undefined && !today(value.today)) return false
  const ids = new Set<string>()
  return list(value.tasks, 60) && value.tasks.every((entry) => task(entry, ids))
}

/** Reads a plan's data. A figure with unreadable data keeps its plain links. */
export function readPlan(text: string): { ok: true; value: PlanData } | { ok: false } {
  if (typeof text !== 'string' || text.length > limit || new TextEncoder().encode(text).length > limit)
    return { ok: false }
  try {
    const value: unknown = JSON.parse(text)
    return isPlanData(value) ? { ok: true, value } : { ok: false }
  } catch (cause) {
    if (cause instanceof SyntaxError) return { ok: false }
    throw cause
  }
}
