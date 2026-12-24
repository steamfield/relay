/** Turns a `dateFormat` into a strict reader and a writer. Mermaid guesses at a date that doesn't match. */

export interface DateFormat {
  /** Whether the format has a time of day. */
  times: boolean
  without?: 'year' | 'date'
  /** Gives milliseconds in UTC, or nothing when the text doesn't match all of the format or the date doesn't exist. */
  read(text: string): number | undefined
  /** Writes a time the way the author has to, for a repair. */
  write(time: number): string
}

const minute = 60_000
const months = [
  'January', 'February', 'March', 'April', 'May', 'June',
  'July', 'August', 'September', 'October', 'November', 'December',
]
/** The parts of a format, then letters in brackets, then any other character. */
const pieces = /YYYY|YY|M{1,4}|Do|DD?|HH?|hh?|mm?|ss?|SSS|ZZ?|[AaxX]|\[[^\]]*\]|[^]/gu
const part = /^(?:[YMDHhmsZAaxX]|SSS)/
/** Where each number is in `2027-01-04T09:30:00.000`, by the first letter of its part. */
const places: Record<string, [number, number]> = {
  Y: [0, 4], M: [5, 7], D: [8, 10], H: [11, 13], h: [11, 13], A: [11, 13], a: [11, 13],
  m: [14, 16], s: [17, 19], S: [20, 23],
}

function ordinal(day: number) {
  const teen = day > 10 && day < 14
  return day + ((!teen && ['th', 'st', 'nd', 'rd'][day % 10]) || 'th')
}

function writeOffset(offset: number, colon: string) {
  const digits = (value: number) => String(value).padStart(2, '0')
  const minutes = Math.abs(offset) / minute
  return (offset < 0 ? '-' : '+') + digits(Math.floor(minutes / 60)) + colon + digits(minutes % 60)
}

/** Writes one part of a format. `offset` is how far the written clock is ahead of UTC, in milliseconds. */
function writePart(piece: string, time: number, offset: number): string {
  if (!part.test(piece)) return piece.length > 1 ? piece.slice(1, -1) : piece
  if (piece === 'x') return String(time)
  if (piece === 'X') return String(Math.floor(time / 1000))
  if (piece[0] === 'Z') return writeOffset(offset, piece === 'Z' ? ':' : '')
  const digits = new Date(time + offset).toISOString().slice(...places[piece[0]])
  const number = Number(digits)
  if (piece === 'YY') return digits.slice(2)
  if (piece === 'MMMM') return months[number - 1]
  if (piece === 'MMM') return months[number - 1].slice(0, 3)
  if (piece === 'Do') return ordinal(number)
  if (piece === 'A') return number < 12 ? 'AM' : 'PM'
  if (piece === 'a') return number < 12 ? 'am' : 'pm'
  if (piece[0] === 'h') return String(number % 12 || 12).padStart(piece.length, '0')
  return piece.length > 1 ? digits : String(number)
}

/** What a part could be, before the date is written back to check it. */
function shapeOf(piece: string) {
  if (piece === 'MMMM') return /^[a-z]+/i
  if (piece === 'MMM') return /^[a-z]{3}/i
  if (piece === 'Do') return /^\d\d?[a-z]{2}/
  if (/a/i.test(piece)) return /^[ap]m/i
  if (piece[0] === 'Z') return /^[+-](0\d|1[0-4]):?\d\d/
  if (/x/i.test(piece)) return /^\d+/
  return new RegExp(`^\\d{1,${Math.max(piece.length, 2)}}`)
}

function readOffset(text: string) {
  const [hours, minutes] = [text.slice(1, 3), text.slice(-2)].map(Number)
  return (text[0] === '-' ? -1 : 1) * (hours * 60 + minutes) * minute
}

/** Splits a text into its parts, by their first letter. Takes each as long as it can be, and never goes back. */
function split(pieces: string[], text: string) {
  const found: Record<string, string> = {}
  for (const piece of pieces) {
    if (!part.test(piece)) {
      text = text.slice(writePart(piece, 0, 0).length)
      continue
    }
    const [value] = shapeOf(piece).exec(text) ?? []
    if (!value) return
    found[piece[0]] = value
    text = text.slice(value.length)
  }
  return found
}

function timeOf(found: Record<string, string>, offset: number) {
  if (found.x) return Number(found.x)
  if (found.X) return Number(found.X) * 1000
  const { Y = '2000', M = '1', D = '1', H, h = '0', m = '0', s = '0', S = '0' } = found
  const year = Y.length > 2 ? Number(Y) : Number(Y) + (Number(Y) > 68 ? 1900 : 2000)
  const month = parseInt(M) || months.findIndex((name) => name.startsWith(M)) + 1
  const half = (found.A ?? found.a)?.toLowerCase()
  const hour = half ? (Number(h) % 12) + (half === 'pm' ? 12 : 0) : Number(h)
  return Date.UTC(year, month - 1, parseInt(D), Number(H ?? hour), Number(m), Number(s), Number(S)) - offset
}

/** Reads a format, or says which part of it Relay can't read. */
export function dateFormat(format: string): DateFormat | { unknown: string } | { missing: true } {
  const parts = format.match(pieces) ?? []
  const unknown = parts.find((piece) => /^[a-z]/i.test(piece) && !part.test(piece))
  if (unknown) return { unknown }
  const has = (letters: RegExp) => parts.some((piece) => letters.test(piece))
  const times = has(/^[HhmsSAaxX]/)
  if (!times && !has(/^[YMD]/)) return { missing: true }
  const write = (time: number, offset = 0) => parts.map((piece) => writePart(piece, time, offset)).join('')
  return {
    times,
    without: has(/^[YxX]/) ? undefined : has(/^[MD]/) ? 'year' : 'date',
    read(text) {
      const found = split(parts, text)
      if (!found) return
      const offset = found.Z ? readOffset(found.Z) : 0
      const time = timeOf(found, offset)
      // Writing it back finds 30 February, 24:00, 11st and whatever is left over at the end.
      return !Number.isNaN(new Date(time).getTime()) && write(time, offset) === text ? time : undefined
    },
    write: (time) => write(time),
  }
}
