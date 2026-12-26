/** What the words of a picture are, and the two shapes they take: a table and nested lists. Both escape their text. */
import { escape } from '../text.js'

/** All three are made from `picture.data`. */
export interface PictureWords {
  /** The line that opens it: "See the numbers" or "See it as a list". */
  label: string
  /** The table or the list, escaped. */
  html: string
  spoken: string
}

/**
 * Writes a table whose first column names each row.
 *
 * @param caption - What its values measure, when no column says it.
 */
export function table(columns: string[], rows: string[][], caption = ''): string {
  const headings = columns.map((column) => `<th scope="col">${escape(column)}</th>`).join('')
  const body = rows.map(([name, ...cells]) =>
    `<tr><th scope="row">${escape(name)}</th>${cells.map((cell) => `<td>${escape(cell)}</td>`).join('')}</tr>`)
  const above = caption && `<caption>${escape(caption)}</caption>`
  return `<table>${above}<thead><tr>${headings}</tr></thead><tbody>${body.join('')}</tbody></table>`
}

/** One line of a list, and the lines under it. */
export interface Item {
  text: string
  inside?: Item[]
}

/** Writes lists in lists. `ordered` numbers the outermost one. */
export function nestedList(items: Item[], ordered = false): string {
  const lines = items.map(({ text, inside }) => `<li>${escape(text)}${inside?.length ? nestedList(inside) : ''}</li>`)
  const tag = ordered ? 'ol' : 'ul'
  return `<${tag}>${lines.join('')}</${tag}>`
}
