/** The two shapes a picture's words take: a table and nested lists. Both escape what they are given. */
import { escape } from '../ink.js'

/** Writes a table whose first column names each row. */
export function table(columns: string[], rows: string[][]): string {
  const headings = columns.map((column) => `<th scope="col">${escape(column)}</th>`).join('')
  const body = rows.map(([name, ...cells]) =>
    `<tr><th scope="row">${escape(name)}</th>${cells.map((cell) => `<td>${escape(cell)}</td>`).join('')}</tr>`)
  return `<table><thead><tr>${headings}</tr></thead><tbody>${body.join('')}</tbody></table>`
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
