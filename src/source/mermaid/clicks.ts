/** Reads the address of a `click`, and collects what a diagram asks for that Relay leaves out. */
import { entityAt } from '@mermaid-js/core/text'
import type { FlowStatementNode } from '@mermaid-js/diagram-flowchart/language'
import { isSafeAddress } from '../../address.js'
import type { Span } from '../../contract.js'
import { inOrder, thenLines, type Notice } from '../notices.js'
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
export function ignoredWarnings(ignored: Ignored): Notice[] {
  const repair = 'Remove it, or keep it for Mermaid.'
  return inOrder(
    [...ignored].map(([kind, places]) => ({
      code: 'W_IGNORED', places, message: thenLines('Relay ignores ' + kind + '.'), repair,
    })),
  )
}

/** Visits the statements in all groups of one view in source order. */
export function* statementsIn(children: FlowStatementNode[]): Generator<FlowStatementNode> {
  for (const child of children) {
    yield child
    if (child.type === 'Subgraph') yield* statementsIn(child.children)
  }
}

/** Finds each ID after the one before it. */
export function placesOf(ids: string[], source: string, cursor: number): (Range & { id: string })[] {
  return ids.map((id) => {
    const start = source.indexOf(id, cursor)
    cursor = start + id.length
    return { id, start, end: cursor }
  })
}

/** Finds each part, group or link that a `click`, `class` or `style` line names, in the order it names them. */
export function targetsOf(
  statement: FlowStatementNode | { type: string; range: Range; refs: string[] }, source: string,
): (Range & { id: string })[] {
  if (statement.type !== 'Click' && statement.type !== 'Class' && statement.type !== 'Style') return []
  const ids = statement.type === 'Class' ? statement.refs.slice(0, -1) : statement.refs
  return placesOf(ids, source, statement.range.start + statement.type.length)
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

/**
 * Reads the first quoted string as an address. Mermaid accepts both #35; and &#35; for a hash.
 * @throws A positioned diagnostic for an unsafe or overlong address.
 */
export function address(source: string, range: Range, locate: Locate) {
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

/** Finds the callback a `click` names. The word `call` can stand before it, and can hold its letters. */
function callbackRange(source: string, name: string, after: number): Range {
  const written = source.slice(after)
  const blank = /^\s*/.exec(written)![0].length
  const call = /^\s*call\s+/.exec(written)?.[0].length
  const start = after + (call && written.startsWith(name, call) ? call : blank)
  return { start, end: start + name.length }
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
    const targets = targetsOf(statement, source)
    for (const target of targets)
      if (!parts.has(target.id))
        fail('E_REFERENCE', locate(target), 'No part is called ' + target.id + '.', 'Name a part here.')
    if (callback) {
      ignore(ignored, 'click callbacks', locate(callbackRange(source, callback.name, targets.at(-1)!.end)))
      continue
    }
    const href = address(source, range, locate)
    for (const id of refs) addresses.set(id, href)
  }
  return addresses
}
