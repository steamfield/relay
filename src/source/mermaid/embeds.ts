/** Reads the part an embedded diagram belongs to and locates its source. */
import { flowchartTokens, FlowTokenKind, type FlowStatementNode } from '@mermaid-js/diagram-flowchart/language'
import { readLabel } from './labels.js'
import type { Locate, Range } from './parse.js'
import { diagramType } from './preamble.js'
import { readId, type Named } from './parts.js'

type EmbedStatement = Extract<FlowStatementNode, { type: 'Embed' }>

/** `mermaid id["Title"] { … }`. The part uses its ID when the title is absent. */
export interface Embed extends Named {
  /** The other diagram's text, as offsets in this one's source. */
  body: Range
}

/** Before parsing, hide commands inside blocks from the host's marker and declaration searches. */
export function outerSource(source: string) {
  if (!source.includes('mermaid') || !source.includes('%%@')) return source
  // A label in a sequence can look like the start of a block.
  if (diagramType(source) !== 'flowchart') return source
  let outer = ''
  let start: number | undefined
  for (const { kind, range } of flowchartTokens(source)) {
    if (kind === FlowTokenKind.EmbedOpen) start = range.end
    if (kind !== FlowTokenKind.EmbedEnd || start === undefined) continue
    outer += source.slice(outer.length, start) + source.slice(start, range.start).replace(/[^\r\n]/g, ' ')
    start = undefined
  }
  // An unclosed block hides nothing, so the parser gets to report it.
  return outer + source.slice(outer.length)
}

/**
 * Reads the head of an embedded diagram. Mermaid doesn't read its body, and neither does this.
 *
 * @throws An error with a `diagnostic` at a name or a title Relay can't use.
 */
export function readEmbed(statement: EmbedStatement, source: string, locate: Locate): Embed {
  const { name, nameRange, title, range } = statement
  const id = readId(name, nameRange, 'node', source, locate)
  const label = title && readLabel(title, 80, source, locate)
  // Mermaid strips comments at both ends of bodyRange. Those comments can be Relay commands.
  const start = source.indexOf('\n', range.start) + 1
  const end = source.lastIndexOf('\n', range.end - 1) + 1
  return {
    id,
    label: label?.text || id,
    idRange: locate(nameRange),
    labelRange: label?.range,
    range: locate(range),
    body: { start, end },
  }
}
