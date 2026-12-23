/** Reads a Mermaid link: its line, its ends and its text. */
import type { FlowEdge, FlowModelEdge } from '@mermaid-js/diagram-flowchart/language'
import type { Edge, Span } from '../../contract.js'
import { fail } from '../syntax.mjs'
import { readLabel } from './labels.js'
import type { Locate } from './parse.js'

type Connector = Pick<Edge, 'style' | 'weight'>

const textLimit = 40
const lines = new Map<string, Connector>([
  ['normal', { style: 'solid', weight: 'normal' }],
  ['dotted', { style: 'dotted', weight: 'normal' }],
  ['thick', { style: 'solid', weight: 'thick' }],
])
/** The ID an author gives a link, up to the line or the arrowhead it belongs to. */
const ownId = /^[^\s|]+?@\s*(?=[xo<]?[-=.~])/

/** Returns how Relay draws a link, or undefined for a line or an end it doesn't draw yet. */
export function connectorOf(edge: FlowModelEdge): Connector | undefined {
  return edge.type === 'arrow_point' && edge.length === 1 ? lines.get(edge.stroke) : undefined
}

/**
 * Reads one link between two parts.
 *
 * @param edge - The link where it's written. With `&`, several share one place.
 * @param model - What Mermaid made of it.
 * @throws An error with a `diagnostic` at a line, an end or a label Relay can't draw.
 */
export function readLink(
  edge: FlowEdge,
  model: FlowModelEdge,
  source: string,
  locate: Locate,
): Connector & { label: string; range: Span; labelRange?: Span } {
  const written = source.slice(edge.linkRange.start, edge.linkRange.end)
  const link = written.trim()
  const start = edge.linkRange.start + written.indexOf(link)
  const connector = connectorOf(model)
  if (!connector) {
    const id = ownId.exec(link)?.[0] ?? ''
    const arrow = link.slice(id.length).split('|', 1)[0].trimEnd()
    fail(
      'E_UNSUPPORTED',
      locate({ start: start + id.length, end: start + id.length + arrow.length }),
      'Relay can’t draw this kind of link yet.',
      'Use a --> b, a -.-> b or a ==> b.',
    )
  }
  const range = locate({ start, end: start + link.length })
  const label = edge.label && readLabel(edge.label, textLimit, source, locate)
  if (!label?.text) return { ...connector, label: '', range }
  return { ...connector, label: label.text, range, labelRange: label.range }
}
