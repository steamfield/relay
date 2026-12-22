/** Prints a summary as text: the tree of views, then what to fix. */
import type { Summary, ViewSummary } from './summary.js'

const plural = (count: number, word: string) => count + ' ' + word + (count === 1 ? '' : 's')
const size = ({ width, height }: { width: number; height: number }) => width + ' x ' + height

/** A diagram without a view declaration has no path of its own. */
const nameOf = ({ path, line }: ViewSummary) => (path === 'diagram' ? 'line ' + line : path)

function note({ fit }: ViewSummary): string {
  if (fit.kind === 'turned') return 'turned' + (fit.needs ? ', needs ' + (fit.atLeast ? 'over ' : '') + fit.needs : '')
  if (fit.kind === 'crowded') return 'turned, too many parts'
  return fit.kind === 'wide' ? 'too wide' : ''
}

function row(view: ViewSummary): string[] {
  const indent = '  '.repeat(view.path.split('.').length)
  return [
    indent + nameOf(view),
    plural(view.parts, 'part'),
    size(view.wide),
    'phone ' + size(view.phone) + (view.phone.scrolls ? ', scrolls' : ''),
    note(view),
  ]
}

function table(rows: string[][]): string[] {
  const widths = rows[0]?.map((_, column) => Math.max(...rows.map((cells) => cells[column].length))) ?? []
  return rows.map((cells) =>
    cells
      .map((cell, column) => cell.padEnd(widths[column]))
      .join('   ')
      .trimEnd(),
  )
}

/** Returns a summary as text, under the name the document goes by. */
export function describe(name: string, summary: Summary): string {
  const { diagrams, parts, column, findings, message } = summary
  const views = diagrams.flat()
  const heading = `${name}: ${plural(views.length, 'diagram')}, ${plural(parts, 'part')}, checked for a ${column} px column`
  const blocks = [views.length ? [heading, '', ...table(views.map(row))].join('\n') : `${name}: ${message}`]
  for (const { code, severity, range, message, repair } of findings)
    blocks.push(`${name}:${range?.line ?? 1} ${severity} ${code} ${message}\n  ${repair}`)
  return blocks.join('\n\n')
}
