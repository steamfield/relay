/** Walks a Mermaid class diagram into the records Relay's commands and views are built from. */
import { fail } from '../syntax.mjs'
import type { Graph } from './flowchart.js'
import { codeOf, locator } from './parse.js'

/**
 * A class diagram before Relay commands. Classes are square nodes with a section of fields and one of methods,
 * lollipops are round ones without either, and namespaces are groups.
 */
export interface ClassGraph extends Graph {
  type: 'class'
  anyDirection?: true
}

/**
 * Reads a class diagram.
 *
 * @throws An error with a `diagnostic` at the first thing Relay can't draw.
 */
export function readClass(source: string): ClassGraph {
  const start = codeOf(source).search(/\S/)
  return fail(
    'E_UNSUPPORTED',
    locator(source)({ start, end: start + 'classDiagram'.length }),
    'Relay can’t draw a class diagram yet.',
    'Use a flowchart, or keep this one for Mermaid.',
  )
}
