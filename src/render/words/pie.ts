/** What a pie says: a table of its slices with their shares. */
import type { PictureData } from '../../contract.js'
import type { PictureWords } from '../picture-text.js'
import { table } from './markup.js'

/** "42%". A slice that is there but too small for a whole percent is "under 1%". */
function shareText(value: number, total: number): string {
  const percent = (value / total) * 100
  return percent > 0 && percent < 1 ? 'under 1%' : Math.round(percent) + '%'
}

export function pieWords({ slices }: Extract<PictureData, { kind: 'pie' }>): PictureWords {
  const sumOf = (scale: number) => slices.reduce((sum, { value }) => sum + value / scale, 0)
  // Two of the largest numbers add up to Infinity, and then each is taken as a part of the largest.
  const scale = Number.isFinite(sumOf(1)) ? 1 : Math.max(...slices.map(({ value }) => value))
  const total = sumOf(scale)
  const rows = slices.map(({ name, value }) => [name, String(value), shareText(value / scale, total)])
  return {
    label: 'See the numbers',
    html: table(['Name', 'Value', 'Share'], rows),
    spoken: rows.map(([name, value, share]) => `${name}: ${value}, ${share}.`).join(' '),
  }
}
