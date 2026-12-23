/** Walks a Mermaid flowchart into the records Relay's commands and views are built from. */
import type { Edge, Part, Span, View } from '../../contract.js'

interface Named {
  id: string
  label: string
  idRange: Span
  labelRange?: Span
  range: Span
}
/** What a flowchart says before any Relay command is read. */
export interface Graph {
  direction: View['direction']
  headerRange: Span
  nodes: (Named & Pick<Part, 'shape' | 'group'>)[]
  groups: (Named & { nodes: string[] })[]
  edges: (Omit<Edge, 'heavy'> & { range: Span; labelRange?: Span })[]
  /** Every place the graph names a part or a group, in source order. */
  mentions: { id: string; range: Span }[]
}

/**
 * Reads a flowchart. It lists what Relay draws, and refuses everything else.
 *
 * @throws An error with a `diagnostic` at the exact token Relay can't draw.
 */
export function readFlowchart(source: string): Graph {
  throw new Error('not implemented: ' + source.length)
}
