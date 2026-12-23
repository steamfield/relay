/** Walks a Mermaid sequence diagram into the records Relay's commands and views are built from. */
import type { Sequence, View } from '../../contract.js'
import type { Graph } from './flowchart.js'

/** What a sequence diagram says before any Relay command is read. Participants are `nodes`, messages are `edges`. */
export interface SequenceGraph extends Graph {
  type: 'sequence'
  sequence: Sequence
  accessible?: View['accessible']
}

/**
 * Reads a sequence diagram.
 *
 * @throws An error with a `diagnostic` at the first statement Mermaid refuses or Relay doesn't draw.
 */
export function readSequence(source: string): SequenceGraph {
  throw new Error('not implemented: ' + source.length)
}
