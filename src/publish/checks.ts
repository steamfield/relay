import { freeze, type Diagnostic } from '../contract.js'
import { asAdvice } from '../markdown/advice.js'
import { compileDocument, type Block, type Document } from '../markdown/index.js'
import type { ValidationOptions } from './options.js'

export { skippedIn } from '../markdown/index.js'
export { DEFAULT_WIDTH, options, type PublishOptions, type ValidationOptions } from './options.js'

export interface Finding extends Diagnostic {
  document: string
  revision: string
  block?: number
  stage: 'markdown' | 'graph' | 'story' | 'view' | 'layout' | 'render'
}
export interface ValidationReport {
  version: 1
  document: string
  revision: string
  status: 'none' | 'valid' | 'invalid'
  valid: boolean
  message: string
  diagnostics: Finding[]
}

export function analyze(markdown: unknown, opts: ValidationOptions) {
  const { host, plain } = opts
  return compileDocument(markdown, { host, mode: plain === 'warn' ? 'warn' : plain ? 'plain' : 'marker' })
}

/** A malformed closer is a clue only. Never generate an edit that could consume later prose. */
function delimiter(block: Block, markdown: string, original: Diagnostic) {
  const { start, line, column } = block.range
  const marker = block.marker
  const range = { start, end: start + marker.length, line, column, endColumn: column + marker.length }
  const row = block.mapping.find((m) => /^[ \t>]*(?:`{2,}|~{2,})\s*$/.test(markdown.slice(m.start, m.end)))
  const repair =
    'Close the block with ' + marker + ' on its own line, keeping the same quote or list indentation.'
  if (!row) return { ...original, range, repair, expected: [marker] }
  const match = /[`~]+/.exec(markdown.slice(row.start, row.end))!
  const pos = row.start + match.index
  const related = { start: pos, end: pos + match[0].length, line: row.line, column: match.index + 1 }
  return { ...original, range, repair, related, expected: [marker], actual: match[0] }
}

export function finding(
  doc: Document,
  id: string,
  diagnostic: Diagnostic,
  stage?: Finding['stage'],
): Finding {
  const { range } = diagnostic
  const index = range
    ? doc.blocks.findIndex((b) => range.start >= b.range.start && range.start <= b.range.end)
    : -1
  const block = doc.blocks[index]
  let item = asAdvice(doc.blocks, diagnostic)
  if (block && !block.closed && range?.start === block.range.start && diagnostic.code === 'E_SYNTAX') {
    item = delimiter(block, doc.markdown, item)
    stage = 'markdown'
  }
  const row = block?.mapping.find((m) => m.line === range?.line)
  const command = row && /^\s*%%@(\w+)/.exec(doc.markdown.slice(row.start + row.prefix.length, row.end))?.[1]
  const token = range && doc.markdown.slice(range.start, range.end)
  const actual = item.expected && !item.actual && token && /^[\w-]{1,80}$/.test(token) ? token : undefined
  const view = doc.roots.flatMap((root) => root.views).findLast(
    (v) =>
      range &&
      v.fence.start === block?.range.start &&
      (v.pathRange?.start === range.start || (v.range.start <= range.start && range.end <= v.range.end)),
  )
  const path = view?.pathRange ? view.path : undefined
  return {
    ...item,
    ...(actual && { actual }),
    ...(index >= 0 && { block: index + 1 }),
    ...(path && !item.path && { path, pathRange: view?.pathRange }),
    stage: stage ?? (command === 'view' ? 'view' : command ? 'story' : 'graph'),
    document: id,
    revision: doc.revision,
  }
}

/** Settings apply to the document as a whole, before any finding with a source location. */
export function findings(doc: Document, id: string, warnings: Diagnostic[]) {
  return [
    ...warnings.map((d) => finding(doc, id, d, 'render')),
    ...doc.diagnostics.map((d) => finding(doc, id, d)),
  ]
}

/** @param drawn - How many diagrams could be drawn. Before any layout, that's every one that could be read. */
export function report(
  doc: Document,
  id: string,
  findings = doc.diagnostics.map((d) => finding(doc, id, d)),
  drawn = doc.roots.length,
): ValidationReport {
  const diagnostics = findings.map(({ cause, ...safe }) => safe)
  const valid = !diagnostics.some((item) => item.severity === 'error')
  // An ordinary fence Relay can't draw is a diagram all the same, and its warning says why.
  const found = doc.roots.length > 0 || doc.blocks.some(({ lenient }) => lenient)
  const status = !valid ? 'invalid' : found ? 'valid' : 'none'
  const message =
    status === 'invalid'
      ? 'Review the marked errors before publishing.'
      : status === 'none'
        ? doc.mode === 'warn'
          ? 'No diagrams found. Add a mermaid fence with a diagram Relay draws.'
          : 'No Relay diagrams found. Use a mermaid fence with %%@relay 1 after the graph.'
        : drawn
          ? 'All selected diagrams are valid.'
          : 'Relay can’t draw the diagrams here. The warnings say why.'
  return freeze({ version: 1, document: id, revision: doc.revision, valid, status, diagnostics, message })
}
