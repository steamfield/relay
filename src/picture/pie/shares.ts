/** Works out the share of each slice, for the drawing and for the table beside it. */

/**
 * Returns the part of the whole each value is, from 0 to 1.
 *
 * @param values - None is negative, and at least one is more than 0.
 */
export function sharesOf(values: readonly number[]): number[] {
  const sumOf = (scale: number) => values.reduce((sum, value) => sum + value / scale, 0)
  // Two of the largest numbers add up to Infinity, and then each is taken as a part of the largest.
  const scale = Number.isFinite(sumOf(1)) ? 1 : Math.max(...values)
  const total = sumOf(scale)
  return values.map((value) => value / scale / total)
}

/** "42%". A slice too small for a whole percent is "under 1%", and one that leaves too little for another "over 99%". */
export function shareText(share: number): string {
  const percent = share * 100
  if (percent > 99 && percent < 100) return 'over 99%'
  return percent > 0 && percent < 1 ? 'under 1%' : Math.round(percent) + '%'
}
