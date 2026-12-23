/** Walks a Mermaid state diagram into the records Relay's commands and views are built from. */
import type { View } from '../../contract.js'
import type { Graph } from './flowchart.js'

/** A state diagram before Relay commands. States and marks are nodes, composite states groups. */
export interface StateGraph extends Graph {
  type: 'state'
  accessible?: View['accessible']
  anyDirection?: true
}

/**
 * Reads a state diagram.
 *
 * @param options.story - Whether the source has steps, which lowers the limits.
 * @throws An error with a diagnostic at the first statement Mermaid refuses or Relay doesn't draw.
 */
export function readState(_source: string, _options: { story: boolean }): StateGraph {
  throw new Error('not implemented')
}
