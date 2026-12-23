/** Walks a Mermaid ER diagram into the records Relay's commands and views are built from. */
import { fail } from '../syntax.mjs'
import type { Graph } from './flowchart.js'
import { codeOf, locator } from './parse.js'

/** An ER diagram before Relay commands. Tables are nodes with one section of fields, and subgraphs are groups. */
export interface ErGraph extends Graph {
  type: 'er'
  anyDirection?: true
}

/**
 * Reads an ER diagram.
 *
 * @throws An error with a `diagnostic` at the first thing Relay can't draw.
 */
export function readEr(source: string): ErGraph {
  const start = codeOf(source).search(/\S/)
  return fail(
    'E_UNSUPPORTED',
    locator(source)({ start, end: start + 'erDiagram'.length }),
    'Relay can’t draw an ER diagram yet.',
    'Use a flowchart, or keep this one for Mermaid.',
  )
}
