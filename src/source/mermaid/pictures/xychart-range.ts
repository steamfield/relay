/** Works out the range of values that makes the bars of an XY chart start at zero. */
import type { PictureSeries } from '../../../contract.js'

/** The y axis as its author wrote it. */
export interface WrittenAxis {
  /** With its quotes, or an empty string. */
  title: string
  /** Left out when the author gave none. */
  range?: { min: string; max: string }
}

/** The numbers a step can start with. */
const stepStarts = [1, 2, 5, 10]
/** How far a division can be off, as when 0.6 / 0.2 gives a little less than 3. */
const slack = 1e-9

/** Writes a number without an exponent, where Mermaid's parser stops. */
function plain(value: number): string {
  const [, sign, first, rest = '', power] = /^(-?)(\d)(?:\.(\d+))?e([-+]\d+)$/.exec(value.toExponential())!
  const digits = first + rest
  const point = Number(power) + 1
  if (point <= 0) return sign + '0.' + '0'.repeat(-point) + digits
  if (point >= digits.length) return sign + digits.padEnd(point, '0')
  return sign + digits.slice(0, point) + '.' + digits.slice(point)
}

/**
 * Says how far under zero an axis starts. Mermaid ends a bar at the zero only when the axis goes below it, and this
 * is too little to see.
 */
const justUnderZero = (high: number) => Number('-' + plain(high) + 'e-6')

/** Finds a range of whole steps with the zero and every value in it. */
function roundRange(values: number[]): { low: number; high: number } {
  const most = Math.max(0, ...values)
  const least = Math.min(0, ...values)
  const [size, power] = (Math.max(most, -least) / 5).toExponential().split('e')
  const start = stepStarts.find((one) => one >= Number(size) - slack)!
  // Reading the text of a multiple gives 0.3, where 3 * 0.1 gives 0.30000000000000004.
  const multiple = (count: number) => Number(count * start + 'e' + power)
  const step = multiple(1)
  const high = multiple(Math.ceil(most / step - slack))
  const low = multiple(Math.floor(least / step + slack))
  return { low, high: high || low ? high : 1 }
}

const valuesOf = (series: PictureSeries[]) => series.flatMap(({ points }) => points.flatMap(({ y }) => y ?? []))

/** Lists the values that aren't within a range, the furthest first. */
export function valuesOutside(series: PictureSeries[], { min, max }: { min: string; max: string }): number[] {
  const [least, most] = [Number(min), Number(max)].toSorted((a, b) => a - b)
  const distance = (value: number) => Math.max(least - value, value - most)
  return valuesOf(series).filter((value) => distance(value) > 0).toSorted((a, b) => distance(b) - distance(a))
}

/** Extends an author's range to include every point, keeping the spelling of unchanged ends. */
export function extendedRange(series: PictureSeries[], range: NonNullable<WrittenAxis['range']>): [string, string] {
  const falls = Number(range.min) > Number(range.max)
  let [least, most] = falls ? [range.max, range.min] : [range.min, range.max]
  const outside = valuesOutside(series, range)
  const low = Math.min(...outside, Number(least))
  const high = Math.max(...outside, Number(most))
  if (low < Number(least)) least = plain(low)
  if (high > Number(most)) most = plain(high)
  // On a falling axis the longest bar would stand for the smallest value.
  return falls && !series.some(({ type }) => type === 'bar') ? [most, least] : [least, most]
}

/**
 * Returns the line that gives Mermaid the range, or nothing when its own is right. It repeats the title, because an
 * axis written again loses it. A range that leaves out a value becomes longer, because Mermaid draws a bar outside
 * it only up to the end, as if that was its value.
 */
export function rangeLine(series: PictureSeries[], { title, range }: WrittenAxis): string | undefined {
  const line = (low: string, high: string) => ['y-axis', title, low, '-->', high].filter(Boolean).join(' ')
  const hasBars = series.some(({ type }) => type === 'bar')
  if (!range) {
    if (!hasBars) return
    const { low, high } = roundRange(valuesOf(series))
    return line(plain(low || justUnderZero(high)), plain(high))
  }
  const written = extendedRange(series, range)
  if (hasBars && Number(written[0]) === 0 && Number(written[1]) > 0)
    written[0] = plain(justUnderZero(Number(written[1])))
  return written[0] === range.min && written[1] === range.max ? undefined : line(written[0], written[1])
}
