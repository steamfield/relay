/** Reads a Mermaid link: its line, its ends and its text. */
import type { FlowEdge, FlowModelEdge } from '@mermaid-js/diagram-flowchart/language'
import type { Edge, End, Span } from '../../contract.js'
import { fail } from '../syntax.mjs'
import { readLabel } from './labels.js'
import type { Locate } from './parse.js'

type Connector = Pick<Edge, 'style' | 'weight' | 'ends'>

const textLimit = 80
const lines = new Map<string, Connector>([
  ['--', { style: 'solid', weight: 'normal' }],
  ['-.', { style: 'dotted', weight: 'normal' }],
  ['==', { style: 'solid', weight: 'thick' }],
])
/** The ID an author gives a link, up to the line or the arrowhead it belongs to. */
const ownId = /^[^\s|]+?@\s*(?=[xo<]?[-=.~])/

const marks = new Map<string, End>([
  ['<', 'arrow'],
  ['>', 'arrow'],
  ['o', 'circle'],
  ['x', 'cross'],
])

/** Reads the tokens on either side of inline text. A pipe label follows the complete link. */
export function connectorOf(link: string, afterLabel: string): Connector | undefined {
  // Mermaid counts a mixed first mark as line length and can lose the weight too.
  const split = afterLabel && !afterLabel.startsWith('|')
  const closing = split ? afterLabel : link
  const match = /^([xo<]?)(--[-xo>]|==[=xo>]|-?\.-[xo>]?)(?=$|[\s|])/.exec(closing)
  if (!match) return
  const [, first, body] = match
  const style = body.includes('.') ? '-.' : body.slice(0, 2)
  const from = marks.get(link[0]) ?? marks.get(first) ?? 'none'
  const to = marks.get(body.at(-1)!) ?? 'none'
  if (split && !link.replace(/^[xo<]/, '').startsWith(style)) return
  const line = lines.get(style)!
  return from === 'none' && to === 'arrow' ? line : { ...line, ends: { from, to } }
}

/**
 * Reads one link between two parts.
 *
 * @param edge - The link where it's written. With `&`, several share one place.
 * @throws An error with a `diagnostic` at a line, an end or a label Relay can't draw.
 */
export function readLink(
  edge: FlowEdge,
  _model: FlowModelEdge,
  source: string,
  locate: Locate,
): Connector & { label: string; range: Span; labelRange?: Span } {
  const written = source.slice(edge.linkRange.start, edge.linkRange.end)
  const link = written.trim()
  const start = edge.linkRange.start + written.indexOf(link)
  const prefix = edge.label ? source.slice(start, edge.label.range.start) : link
  const id = ownId.exec(prefix)?.[0] ?? ''
  const arrow = link.slice(id.length)
  const afterLabel = edge.label ? source.slice(edge.label.range.end, edge.linkRange.end).trim() : ''
  const connector = connectorOf(arrow, afterLabel)
  if (!connector) {
    const token = arrow.split('|', 1)[0].trimEnd()
    fail(
      'E_UNSUPPORTED',
      locate({ start: start + id.length, end: start + id.length + token.length }),
      'Relay can’t draw this kind of link yet.',
      'Use a --> b, a -.-> b or a ==> b.',
    )
  }
  const range = locate({ start, end: start + link.length })
  const label = edge.label && readLabel(edge.label, textLimit, source, locate)
  if (!label?.text) return { ...connector, label: '', range }
  return { ...connector, label: label.text, range, labelRange: label.range }
}
