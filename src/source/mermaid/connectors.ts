/** Reads a Mermaid link: its line, its ends and its text. */
import type { FlowModelEdge } from '@mermaid-js/diagram-flowchart/language'
import type { Edge, Span } from '../../contract.js'
import { fail, plain } from '../syntax.mjs'
import type { Locate, Range } from './parse.js'

type Connector = Pick<Edge, 'style' | 'weight'>

const textLimit = 40
const lines = new Map<string, Connector>([
  ['normal', { style: 'solid', weight: 'normal' }],
  ['dotted', { style: 'dotted', weight: 'normal' }],
  ['thick', { style: 'solid', weight: 'thick' }],
])

/** Returns how Relay draws a link, or undefined for a line or an end it doesn't draw yet. */
export function connectorOf(edge: FlowModelEdge): Connector | undefined {
  return edge.type === 'arrow_point' && edge.length === 1 ? lines.get(edge.stroke) : undefined
}

/**
 * Explains why Relay doesn't take a link as it's written.
 *
 * @param stop - Refuses the first `length` characters of the link.
 */
function refuseForm(
  link: string,
  connector: Connector | undefined,
  stop: (length: number, message: string, repair: string) => never,
): never {
  if (link.startsWith('&')) stop(1, 'Relay can’t link several parts at once yet.', 'Write one link per line.')
  const name = /^[^\s|]+@/.exec(link)?.[0]
  if (name) stop(name.length, 'Relay can’t use a link’s own ID yet.', 'Remove the ID and the @ after it.')
  if (!connector)
    stop(
      link.split('|', 1)[0].trimEnd().length,
      'Relay can’t draw this kind of link yet.',
      'Use a --> b, a -.-> b or a ==> b.',
    )
  if (/^(?:-->|-\.->|==>)(?:\|[^|]*\|)?$/.test(link))
    stop(link.length, 'Use spaces around connectors.', 'Write a --> b.')
  stop(
    link.length,
    'Relay can’t read text in this place on a link yet.',
    'Put it against the arrow, as in a -->|text| b.',
  )
}

/**
 * Reads the text between two parts. Mermaid's tree hides how a link is spaced and where it breaks, so
 * this checks the source.
 *
 * @param edge - The link Mermaid read there, or undefined where `&` joins two parts.
 * @throws An error with a `diagnostic` at the first token Relay can't draw.
 */
export function readLink(
  edge: FlowModelEdge | undefined,
  source: string,
  between: Range,
  locate: Locate,
): Connector & { label: string; range: Span; labelRange?: Span } {
  const written = source.slice(between.start, between.end)
  const link = written.trim()
  const start = between.start + written.indexOf(link)
  const connector = edge && connectorOf(edge)
  const usual = /^[ \t]+(-->|-\.->|==>)(?:\|([^|\r\n]*)\|)?[ \t]+$/.exec(written)
  if (!usual || !connector)
    refuseForm(link, connector, (length, message, repair) => {
      const range = locate({ start, end: start + length })
      if (connector && /[\r\n]/.test(written))
        fail(
          'E_UNSUPPORTED',
          range,
          'Relay can’t continue a link on the next line yet.',
          'Put the whole link on one line.',
        )
      return fail('E_UNSUPPORTED', range, message, repair)
    })

  const range = locate({ start, end: start + link.length })
  const text = usual[2]
  if (text === undefined) return { ...connector, label: '', range }
  const textStart = start + usual[1].length + 1
  const labelRange = locate({ start: textStart, end: textStart + text.length })
  if (text.includes('"'))
    fail('E_UNSUPPORTED', labelRange, 'Relay can’t read quotes on a link yet.', 'Use plain text such as |lookup|.')
  return { ...connector, label: plain(text, labelRange, textLimit), range, labelRange }
}
