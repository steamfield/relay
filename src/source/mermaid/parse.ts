/** The only place that calls a Mermaid parser. Turns its positions and errors into Relay's. */
import type { FlowDocument, FlowModel } from '@mermaid-js/diagram-flowchart/language'
import type { Span } from '../../contract.js'

/** A range as Mermaid counts it: UTF-16 offsets into the whole source, front matter included. */
export interface Range {
  start: number
  end: number
}
/** A flowchart Mermaid accepted. */
export interface Tree {
  document: FlowDocument
  model: FlowModel
  /** Adds the line and column to a range of Mermaid's. A range over several lines ends with its first. */
  locate(range: Range): Span
}

/**
 * Parses a flowchart with Mermaid 13.
 *
 * @throws An error with a `diagnostic` at the first problem Mermaid reports.
 */
export function parseGraph(source: string): Tree {
  throw new Error('not implemented: ' + source.length)
}
