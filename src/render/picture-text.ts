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
function shareText(share: number): string {
  const percent = share * 100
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
  // Two of the largest numbers add up to Infinity, so each is taken as a part of the largest first.
  const most = Math.max(...slices.map(({ value }) => value))
  const total = slices.reduce((sum, { value }) => sum + value / most, 0)
  const rows = slices.map(({ name, value }) => [name, String(value), shareText(value / most / total)])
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
