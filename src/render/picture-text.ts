/** Says in words what a picture shows, as a table or a list for everyone and in sentences for a screen reader. */
import type { PictureData, View } from '../contract.js'
import { escape } from './ink.js'

/** All three are made from `picture.data`. */
export interface PictureWords {
  /** The line that opens it: "See the numbers" or "See it as a list". */
  label: string
  /** The table or the list, escaped. */
  html: string
  spoken: string
}

type Slices = Extract<PictureData, { kind: 'pie' }>['slices']

/** "42%". A slice that is there but too small for a whole percent is "under 1%". */
function shareText(value: number, total: number): string {
  const percent = (value / total) * 100
  return percent > 0 && percent < 1 ? 'under 1%' : Math.round(percent) + '%'
}

/** Writes a table whose first column names each row. */
function table(columns: string[], rows: string[][]): string {
  const headings = columns.map((column) => `<th scope="col">${escape(column)}</th>`).join('')
  const body = rows.map(([name, ...cells]) =>
    `<tr><th scope="row">${escape(name)}</th>${cells.map((cell) => `<td>${escape(cell)}</td>`).join('')}</tr>`)
  return `<table><thead><tr>${headings}</tr></thead><tbody>${body.join('')}</tbody></table>`
}

function pieWords(slices: Slices): PictureWords {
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

/** Returns the words of a view that has a `picture`. */
export function pictureWords(view: View): PictureWords {
  const { data } = view.picture!
  if (data.kind === 'pie') return pieWords(data.slices)
  throw new Error('Relay has no words for a picture of the kind ' + data.kind)
}
