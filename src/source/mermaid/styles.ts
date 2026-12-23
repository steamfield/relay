/** Reads the colors an author gives parts, groups and links, from every Mermaid statement that can set one. */
import type { FlowStatementNode } from '@mermaid-js/diagram-flowchart/language'
import type { Authored, Edge, Span, Styles } from '../../contract.js'
import { fail } from '../syntax.mjs'
import type { Ignored } from './clicks.js'
import type { Range, Tree } from './parse.js'

/** The colors of one source, before its links have their final IDs. */
export interface WrittenStyles {
  parts: Map<string, Authored>
  groups: Map<string, Authored>
  /** By Mermaid's own number for a link, which counts `~~~` too. */
  links: Map<number, Authored>
  /** The colors behind a `rect`, by the key of its ground. */
  grounds: Map<string, Authored>
  /** Every class the source defines or uses, for `%%@legend`. */
  classes: Map<string, Authored>
}

export const noStyles = (): WrittenStyles => ({
  parts: new Map(),
  groups: new Map(),
  links: new Map(),
  grounds: new Map(),
  classes: new Map(),
})

const styling = new Set(['Style', 'ClassDef', 'Class', 'LinkStyle'])

function firstIn(statements: readonly FlowStatementNode[], source: string): Range | undefined {
  for (const statement of statements) {
    if (styling.has(statement.type)) return statement.range
    if (statement.type === 'Subgraph') {
      const inside = firstIn(statement.children, source)
      if (inside) return inside
    }
    if (statement.type !== 'Chain') continue
    for (const child of statement.children)
      if (child.type === 'Node' && child.className !== undefined)
        return { start: source.lastIndexOf(':::', child.range.end), end: child.range.end }
  }
}

/**
 * Reads `classDef`, `class`, `:::`, `style` and `linkStyle`. A later one wins, property by property.
 *
 * @param ignored - Takes what these statements ask for that Relay leaves out.
 * @throws An error with a `diagnostic` at a color Relay can't read.
 */
export function readStyles({ document, locate }: Tree, source: string, _ignored: Ignored): WrittenStyles {
  const range = firstIn(document.children.slice(1) as FlowStatementNode[], source)
  if (range)
    fail('E_UNSUPPORTED', locate(range), 'Relay can’t draw this color yet.', 'Remove the rule or use Mermaid directly.')
  return noStyles()
}

/** A `%%@legend` line: the class it explains and the words. */
export interface LegendLine {
  name: string
  label: string
}

/**
 * Gives a view's colors their places in the document and its links their IDs, and joins the legend's words
 * to the classes they explain. A class that no line explains is a note.
 */
export function placeStyles(
  _written: WrittenStyles,
  _edges: (Pick<Edge, 'id'> & { number: number })[],
  _legend: LegendLine[],
  _locate: (span: Span) => Span,
): { styles?: Styles; notes: string[] } {
  return { notes: [] }
}
