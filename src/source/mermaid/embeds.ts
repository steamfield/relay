/** Reads the part an embedded diagram belongs to and locates its source. */
import { flowchartTokens, FlowTokenKind, type FlowStatementNode } from '@mermaid-js/diagram-flowchart/language'
import { stateTokens, StateTokenKind, type StateStatementNode } from '@mermaid-js/diagram-state/language'
import { readLabel } from './labels.js'
import { readText } from './reading.js'
import type { Locate, Range } from './parse.js'
import { diagramType } from './preamble.js'
import { readId, type Named } from './parts.js'

type EmbedStatement = Extract<FlowStatementNode, { type: 'Embed' }>
type StateEmbed = Extract<StateStatementNode, { type: 'Embed' }>

/** `mermaid id["Title"] { … }`. The part uses its ID when the title is absent. */
export interface Embed extends Named {
  /** The other diagram's text, as offsets in this one's source. */
  body: Range
}

/** Before parsing, hide commands inside blocks from the host's marker and declaration searches. */
export function outerSource(source: string) {
  if (!source.includes('mermaid') || !source.includes('%%@')) return source
  // A label in a sequence can look like the start of a block.
  const type = diagramType(source)
  if (type !== 'flowchart' && type !== 'state') return source
  const tokens = type === 'state' ? stateTokens(source) : flowchartTokens(source)
  const kinds = type === 'state' ? StateTokenKind : FlowTokenKind
  let outer = ''
  let start: number | undefined
  for (const { kind, range } of tokens) {
    if (kind === kinds.EmbedOpen) start = range.end
    if (kind !== kinds.EmbedEnd || start === undefined) continue
    outer += source.slice(outer.length, start) + source.slice(start, range.start).replace(/[^\r\n]/g, ' ')
    start = undefined
  }
  // An unclosed block hides nothing, so the parser gets to report it.
  return outer + source.slice(outer.length)
}

function bodyOf(source: string, range: Range) {
  // Mermaid strips comments at both ends of bodyRange. Those comments can be Relay commands.
  const start = source.indexOf('\n', range.start) + 1
  const end = source.lastIndexOf('\n', range.end - 1) + 1
  return { start, end }
}

/**
 * Reads an embedded state’s title and body. Mermaid gives the title without its source range.
 * @throws A positioned diagnostic when the title cannot be drawn.
 */
export function readStateEmbed(statement: StateEmbed, source: string, locate: Locate): Embed {
  const { name: id, nameRange, title, range } = statement
  const body = bodyOf(source, range)
  const head = { id, idRange: locate(nameRange), range: locate(range), body }
  if (!title) return { ...head, label: id }
  const start = source.indexOf('[', nameRange.end) + 1
  const end = source.lastIndexOf(']', body.start)
  const quote = source[start] === '"' ? 1 : 0
  const label = readText(title, { start: start + quote, end: end - quote }, locate)
  return { ...head, label: label.text || id, labelRange: label.range }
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
  return {
    id,
    label: label?.text || id,
    idRange: locate(nameRange),
    labelRange: label?.range,
    range: locate(range),
    body: bodyOf(source, range),
  }
}
