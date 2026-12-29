/** Words for what Relay drew: a summary as text, and the phrases a page of drawings shares with it. */
import { insideText } from '../contract.js'
import { pictureNames } from '../picture/kinds.js'
import { idsIn, spelledPath } from '../paths.js'
import { counted } from '../sentences.js'
import type { Summary, ViewSummary } from './summary.js'

const size = ({ width, height }: { width: number; height: number }) => width + ' x ' + height

/** A diagram without a view declaration has no path of its own. */
export const nameOf = ({ path, line }: ViewSummary) => (path === 'diagram' ? 'line ' + line : spelledPath(path))

function counts({ parts, messages, type, picture }: ViewSummary) {
  if (picture) return pictureNames[picture]
  if (type) return insideText({ type, count: parts })
  return counted(parts, 'part') + (messages === undefined ? '' : ', ' + counted(messages, 'message'))
}

function note({ fit }: ViewSummary): string {
  if (fit.kind === 'turned')
    return 'turned' + (fit.needs ? ', needs ' + (fit.atLeast ? 'over ' : '') + fit.needs : '')
  if (fit.kind === 'crowded') return 'turned, too many parts'
  return fit.kind === 'wide' ? 'too wide' : ''
}

const phoneSize = ({ phone }: ViewSummary, width?: number) =>
  'phone ' + size(phone) + (width ? ' of ' + width : '') + (phone.scrolls ? ', scrolls' : '')

/** Returns what there is to say about one drawing of a view: its name, its parts, its size and how it fits. */
export function facts(view: ViewSummary, layout: 'wide' | 'compact'): string[] {
  const drawn = layout === 'compact' ? [phoneSize(view)] : [size(view.wide), note(view)]
  return [nameOf(view), counts(view), ...drawn].filter(Boolean)
}

/** Returns how much a document draws, and the room it was drawn for. */
export function totals(
  { diagrams, parts, column }: Pick<Summary, 'diagrams' | 'parts' | 'column'>,
  layout: 'wide' | 'compact' = 'wide',
): string {
  const room = layout === 'compact' ? 'drawn for a phone' : `checked for a ${column} px column`
  return [counted(diagrams.flat().length, 'diagram'), counted(parts, 'part'), room].join(', ')
}

function row(view: ViewSummary, phoneWidth: number): string[] {
  const indent = '  '.repeat(idsIn(view.path).length)
  return [indent + nameOf(view), counts(view), size(view.wide), phoneSize(view, phoneWidth), note(view)]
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

const shownWarnings = 20

/** Writes the errors, then the first warnings, then how many warnings are left. */
function problems(name: string, findings: Summary['findings']): string[] {
  const written = (kind: 'error' | 'warning') =>
    findings
      .filter(({ severity }) => severity === kind)
      .map(({ code, severity, range, message, repair }) =>
        `${name}:${range?.line ?? 1} ${severity} ${code} ${message}\n  ${repair}`)
  const warnings = written('warning')
  const left = warnings.length - shownWarnings
  const more = left > 0 ? ['and ' + counted(left, 'more warning') + '.'] : []
  return [...written('error'), ...warnings.slice(0, shownWarnings), ...more]
}

/** Says which fence has no drawing and why, under the name the document goes by. */
export function skippedLine(name: string, { line, type, reason }: Summary['skipped'][number]): string {
  return `${name}:${line} skipped ${type || 'mermaid fence'}. ${reason}`
}

/** Returns a summary as text, under the name the document goes by. */
export function describe(name: string, summary: Summary): string {
  const { diagrams, findings, message } = summary
  const views = diagrams.flat()
  const heading = `${name}: ${totals(summary)}`
  const rows = table(views.map((view) => row(view, summary.phoneWidth)))
  const blocks = [views.length ? [heading, '', ...rows].join('\n') : `${name}: ${message}`]
  for (const skipped of summary.skipped) blocks.push(skippedLine(name, skipped))
  for (const view of views)
    for (const text of view.notes ?? []) blocks.push(`${name}:${view.line} note ${text}`)
  return [...blocks, ...problems(name, findings)].join('\n\n')
}
