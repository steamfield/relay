/** Reads the line and the ends of a Mermaid link. */
import type { FlowModelEdge } from '@mermaid-js/diagram-flowchart/language'
import type { Edge } from '../../contract.js'

/** Returns how Relay draws a link, or undefined for a line or an end it doesn't draw yet. */
export function connectorOf(edge: FlowModelEdge): Pick<Edge, 'style' | 'weight'> | undefined {
  throw new Error('not implemented: ' + edge.type)
}
