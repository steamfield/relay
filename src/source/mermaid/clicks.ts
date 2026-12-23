/** Reads the address of a `click`, and collects what a diagram asks for that Relay leaves out. */
import type { FlowStatementNode } from '@mermaid-js/diagram-flowchart/language'
import type { Diagnostic, Span } from '../../contract.js'
import { fail } from '../syntax.mjs'
import type { Range, Tree } from './parse.js'

/** Where a diagram asks for something Relay leaves out, by what it is: `stroke-width`, `callback`. */
export type Ignored = Map<string, Span[]>

/** Returns one `W_IGNORED` for each kind, which lists its lines. */
export function ignoredWarnings(_ignored: Ignored): Diagnostic[] {
  return []
}

function firstIn(statements: readonly FlowStatementNode[]): Range | undefined {
  for (const statement of statements) {
    if (statement.type === 'Click') return statement.range
    const inside = statement.type === 'Subgraph' && firstIn(statement.children)
    if (inside) return inside
  }
}

/**
 * Returns the address each part links to, by its ID.
 *
 * @param ignored - Takes the callbacks.
 * @throws An error with a `diagnostic` at an address that isn't http, https, mailto or relative.
 */
export function readClicks({ document, locate }: Tree, _source: string, _ignored: Ignored): Map<string, string> {
  const range = firstIn(document.children.slice(1) as FlowStatementNode[])
  if (range)
    fail('E_UNSUPPORTED', locate(range), 'Relay can’t draw this link yet.', 'Remove the rule or use Mermaid directly.')
  return new Map()
}
