/** Extends an XY chart's range to cover all its values. */
import type { PictureSeries } from '../../../contract.js'

const valuesOf = (series: PictureSeries[]) => series.flatMap(({ points }) => points.flatMap(({ y }) => y ?? []))

/** Lists the values that aren't within a range, the furthest first. */
export function valuesOutside(series: PictureSeries[], { min, max }: { min: string; max: string }): number[] {
  const [least, most] = [Number(min), Number(max)].toSorted((a, b) => a - b)
  const distance = (value: number) => Math.max(least - value, value - most)
  return valuesOf(series).filter((value) => distance(value) > 0).toSorted((a, b) => distance(b) - distance(a))
}

/** Extends an author's range to include every point. */
export function extendedRange(series: PictureSeries[], range: { min: string; max: string }): [number, number] {
  const falls = Number(range.min) > Number(range.max)
  const values = [Number(range.min) || 0, Number(range.max) || 0, ...valuesOf(series)]
  const least = Math.min(...values)
  const most = Math.max(...values)
  // On a falling axis the longest bar would stand for the smallest value.
  return falls && !series.some(({ type }) => type === 'bar') ? [most, least] : [least, most]
}
