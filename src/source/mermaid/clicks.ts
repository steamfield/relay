/** Reads the address of a `click`, and collects what a diagram asks for that Relay leaves out. */
import { entityAt } from '@mermaid-js/core/text'
import type { FlowStatementNode } from '@mermaid-js/diagram-flowchart/language'
import { isSafeAddress } from '../../address.js'
import type { Diagnostic, Span } from '../../contract.js'
import { issue } from '../diagnostic.mjs'
import { fail } from '../syntax.mjs'
import type { Locate, Range, Tree } from './parse.js'

/** Where a diagram asks for something Relay leaves out, by kind. */
export type Ignored = Map<string, Span[]>

/** Records a property, callback or setting at the token that names it. */
export function ignore(ignored: Ignored, kind: string, range: Span) {
  const earlier = ignored.get(kind)
  if (earlier) earlier.push(range)
  else ignored.set(kind, [range])
}

/** Returns one `W_IGNORED` for each kind, which lists its lines. */
export function ignoredWarnings(ignored: Ignored): Diagnostic[] {
  const warnings: Diagnostic[] = []
  for (const [kind, places] of ignored) {
    const lines = [...new Set(places.map(({ line }) => line))]
    const message = 'Relay ignores ' + kind + '.' + (lines.length > 1 ? ' Lines ' + lines.join(', ') + '.' : '')
    const repair = 'Remove it, or keep it for Mermaid.'
    warnings.push({ ...issue('W_IGNORED', message, repair, places[0]), severity: 'warning' })
  }
  return warnings.sort((a, b) => a.range!.start - b.range!.start)
}

/** Visits the statements in all groups of one view in source order. */
export function* statementsIn(children: FlowStatementNode[]): Generator<FlowStatementNode> {
  for (const child of children) {
    yield child
    if (child.type === 'Subgraph') yield* statementsIn(child.children)
  }
}

/** Finds actual parts. Mermaid also makes a vertex for a `style` with a misspelled target. */
export function partIds({ document, model }: Tree) {
  const ids = new Set<string>()
  for (const statement of statementsIn(document.children)) {
    if (statement.type === 'Embed') ids.add(statement.name)
    if (statement.type === 'Chain')
      for (const child of statement.children) if (child.type === 'Node') ids.add(child.name)
  }
  for (const group of model.subgraphs) ids.delete(group.id)
  return ids
}

/** The first quoted string is the address. Mermaid accepts both #35; and &#35; for a hash. */
function address(source: string, range: Range, locate: Locate) {
  const start = source.indexOf('"', range.start) + 1
  const end = source.indexOf('"', start)
  const written = source.slice(start, end)
  const href = written.replace(/&?#\w+;|&[a-z]+;/gi, (entity) => {
    const html = entity.replace(/^#(?=(?:\d+|x[\da-f]+);)/i, '&#').replace(/^#/, '&')
    return entityAt(html, 0, true)?.[0] ?? entity
  })
  if (!isSafeAddress(href))
    fail(
      'E_UNSUPPORTED', locate({ start, end }),
      'Relay can’t open this address.',
      'Use an http, https or mailto address, or a path on this site.',
    )
  if ([...href].length > 2048)
    fail('E_LIMIT', locate({ start, end }), 'The address exceeds 2048 characters.', 'Shorten the address.')
  return href
}

/**
 * Returns the address each part links to, by its ID.
 *
 * @throws A positioned diagnostic for a missing part or an unsafe or overlong address.
 */
export function readClicks(tree: Tree, source: string, ignored: Ignored): Map<string, string> {
  const { document, locate } = tree
  const parts = partIds(tree)
  const addresses = new Map<string, string>()
  for (const statement of statementsIn(document.children)) {
    if (statement.type !== 'Click') continue
    const { range, refs, callback } = statement
    let cursor = range.start + 'click'.length
    for (const id of refs) {
      const start = source.indexOf(id, cursor)
      cursor = start + id.length
      if (!parts.has(id))
        fail('E_REFERENCE', locate({ start, end: cursor }), 'No part is called ' + id + '.', 'Name a part here.')
    }
    if (callback) {
      const start = source.indexOf(callback.name, cursor)
      ignore(ignored, 'click callbacks', locate({ start, end: start + callback.name.length }))
      continue
    }
    const href = address(source, range, locate)
    for (const id of refs) addresses.set(id, href)
  }
  return addresses
}
