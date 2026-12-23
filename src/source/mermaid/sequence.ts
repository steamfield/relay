/** Walks a Mermaid sequence diagram into the records Relay's commands and views are built from. */
import type {
  SequenceMessageStmt,
  SequenceParticipantStmt,
  SequenceStatementNode,
  SequenceTextStmt,
} from '@mermaid-js/diagram-sequence/language'
import { oneLine, type Edge, type End, type Part, type Sequence, type View } from '../../contract.js'
import { linkId } from '../../links.js'
import { fail } from '../syntax.mjs'
import type { Graph } from './flowchart.js'
import { readLines } from './labels.js'
import { parseSequence, type Locate, type Range, type SequenceTree } from './parse.js'
import { readPreamble } from './preamble.js'
import {
  messageText,
  participantLabel,
  participantWarnings,
  sequenceLabel,
  type Notices,
} from './sequence-text.js'

type Participant = Graph['nodes'][number] & Pick<Part, 'kind'>
type Model = SequenceTree['model']
type Message = Extract<Model['statements'][number], { kind: 'message' }>

/** A sequence before Relay commands. Participants are nodes and messages are edges. */
export interface SequenceGraph extends Graph {
  type: 'sequence'
  nodes: Participant[]
  sequence: Sequence
  accessible?: View['accessible']
}

interface Reading {
  source: string
  locate: Locate
  model: Model
  graph: SequenceGraph
  notices: Notices
  numbers: { next: number; step: number; visible: boolean }
}

const limits = { participants: 12, messages: 60, title: 80, description: 300 }

function appearance(kind: Model['participants'][number]['kind']): Pick<Part, 'kind' | 'shape'> {
  if (kind === 'actor') return { kind: 'person', shape: 'square' }
  if (kind === 'queue') return { kind: 'queue', shape: 'square' }
  if (kind === 'collections') return { kind: 'service', shape: 'stacked' }
  if (kind === 'database' || kind === 'entity') return { kind: 'service', shape: 'cylinder' }
  return { kind: 'service', shape: 'square' }
}

/** A reference can give a participant its column before a declaration gives it a name. */
function mention({ graph, model, locate }: Reading, id: string, at: Range): Participant {
  const range = locate(at)
  graph.mentions.push({ id, range })
  const previous = graph.nodes.find((part) => part.id === id)
  if (previous) return previous
  if (graph.nodes.length === limits.participants)
    fail('E_LIMIT', range, 'A sequence can have up to 12 participants.', 'Split the explanation.')
  const participant = model.participants.find((part) => part.id === id)!
  const part = {
    id,
    label: id,
    range,
    idRange: range,
    declared: false,
    group: null,
    ...appearance(participant.kind),
  }
  graph.nodes.push(part)
  return part
}

function declare(reading: Reading, statement: SequenceParticipantStmt) {
  const { source, locate, model, notices } = reading
  const part = mention(reading, statement.name, statement.nameRange)
  const unknown = model.warnings.some(
    ({ code, range }) => code === 'SEQUENCE_PARTICIPANT_TYPE' && range.start === statement.dataRange?.start,
  )
  const alias = participantLabel(source, statement, unknown, notices, locate)
  if (part.declared && !alias) return
  part.declared = true
  part.range = locate(statement.range)
  part.idRange = locate(statement.nameRange)
  if (alias) {
    part.label = alias.text
    part.labelRange = alias.range
  }
}

/** The two half-head families share the same outline. A reverse head stays on the sender's side. */
function arrowEnds(arrow: Message['arrow']): Edge['ends'] {
  if (arrow === 'solid' || arrow === 'dotted') return
  if (arrow.startsWith('bidirectional')) return { from: 'arrow', to: 'arrow' }
  if (arrow.endsWith('_open')) return { from: 'none', to: 'none' }
  if (arrow.endsWith('_cross')) return { from: 'none', to: 'cross' }
  if (arrow.endsWith('_point')) return { from: 'none', to: 'open' }
  const half: End = arrow.includes('_top') ? 'half-top' : 'half-bottom'
  return arrow.includes('_reverse') ? { from: half, to: 'none' } : { from: 'none', to: half }
}

function unsupported({ source, locate }: Reading, range: Range) {
  const token = /^(?:\w+|\(\)|.)/.exec(source.slice(range.start, range.end))![0]
  fail(
    'E_UNSUPPORTED',
    locate({ start: range.start, end: range.start + token.length }),
    'Relay can’t draw ' + token + ' in a sequence yet.',
    'Remove it or use Mermaid directly.',
  )
}

function addMessage(reading: Reading, statement: SequenceMessageStmt) {
  const { graph, locate, source, model, numbers } = reading
  const { edges, sequence } = graph
  const range = locate(statement.range)
  if (edges.length === limits.messages)
    fail('E_LIMIT', range, 'A sequence can have up to 60 messages.', 'Split the explanation.')
  const message = model.statements.find(
    (item): item is Message => item.kind === 'message' && item.ast === statement.id,
  )!
  const { from, to, arrow, central, activation } = message
  if (central || activation) {
    const { start, end } = statement.arrowRange
    const at = central ? source.indexOf('()', start) : end - 1
    unsupported(reading, { start: at, end })
  }
  for (const child of statement.children) mention(reading, child.name, child.range)
  const { text: label, range: labelRange } = messageText(source, statement.range, locate)
  const ordinal = edges.filter((edge) => edge.from === from && edge.to === to).length + 1
  const id = linkId(from, to, ordinal)
  const style = arrow.includes('dotted') ? 'dotted' : 'solid'
  const ends = arrowEnds(arrow)
  edges.push({ id, from, to, label, labelRange, range, style, weight: 'normal', ...(ends && { ends }) })
  const number = numbers.visible ? String(numbers.next) : undefined
  sequence.items.push({ type: 'message', key: id, ...(number && { number }) })
  // Mermaid counts hidden messages too, rounding fractional steps to two places.
  numbers.next = Math.round((numbers.next + numbers.step) * 100) / 100
}

/** Keeps what the author wrote for screen readers. Mermaid takes an empty line, which says nothing. */
function addAccessible(reading: Reading, key: 'title' | 'description', statement: SequenceTextStmt) {
  const text = paragraph(reading, statement, limits[key])
  if (text) reading.graph.accessible = { ...reading.graph.accessible, [key]: text }
}

/** Reads a title or a description as one paragraph, however the author broke it. */
function paragraph({ locate }: Reading, { text, range }: SequenceTextStmt, limit: number) {
  const read = readLines({ text: text.replace(/\s+/g, ' '), markdown: false, range }, limit, locate)
  return oneLine(read.text)
}

function readStatement(reading: Reading, statement: SequenceStatementNode) {
  const { graph, numbers, locate } = reading
  switch (statement.type) {
    case 'Participant':
      if (statement.create || statement.keyword === 'destroy') return unsupported(reading, statement.range)
      return declare(reading, statement)
    case 'Message':
      return addMessage(reading, statement)
    case 'Autonumber':
      numbers.visible = statement.visible
      if (statement.start) numbers.next = statement.start
      if (statement.step) numbers.step = statement.step
      return
    case 'Title':
      graph.title = paragraph(reading, statement, limits.title)
      return
    case 'AccTitle':
      return addAccessible(reading, 'title', statement)
    case 'AccDescr':
      return addAccessible(reading, 'description', statement)
    default:
      unsupported(reading, statement.range)
  }
}

/**
 * Reads a sequence diagram.
 *
 * @throws An error with a diagnostic at the first statement Mermaid refuses or Relay doesn't draw.
 */
export function readSequence(source: string): SequenceGraph {
  const { document, model, locate } = parseSequence(source)
  const [header, ...statements] = document.children
  const graph: SequenceGraph = {
    ...readPreamble(source, locate),
    type: 'sequence',
    direction: 'TB',
    headerRange: locate(header.range),
    statements: document.children.map(({ range }) => ({ range: locate(range), end: range.end })),
    nodes: [],
    edges: [],
    groups: [],
    mentions: [],
    sequence: { items: [] },
  }
  const reading: Reading = {
    source,
    locate,
    model,
    graph,
    notices: new Map(),
    numbers: { next: 1, step: 1, visible: false },
  }
  for (const statement of statements) readStatement(reading, statement)
  if (!graph.nodes.length)
    fail('E_SYNTAX', graph.headerRange, 'The sequence has no participants.', 'Add a participant or a message.')
  for (const part of graph.nodes) {
    if (part.labelRange) continue
    const { start, end } = part.idRange
    part.label = sequenceLabel(source.slice(start, end), part.idRange, locate).text
  }
  graph.warnings.push(...participantWarnings(reading.notices))
  return graph
}
