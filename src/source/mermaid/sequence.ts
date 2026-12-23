/** Walks a Mermaid sequence diagram into the records Relay's commands and views are built from. */
import type {
  SequenceMessageStmt,
  SequenceParticipantStmt,
  SequenceStatementNode,
  SequenceTextStmt,
} from '@mermaid-js/diagram-sequence/language'
import {
  oneLine,
  type Edge,
  type End,
  type Part,
  type Sequence,
  type Span,
  type View,
} from '../../contract.js'
import { linkId } from '../../links.js'
import { fail } from '../syntax.mjs'
import type { Graph } from './flowchart.js'
import { readLines } from './labels.js'
import { parseSequence, type Locate, type Range, type SequenceTree } from './parse.js'
import { readPreamble } from './preamble.js'
import {
  nameBoxes,
  nextKey,
  readActivation,
  readBox,
  readFragment,
  readGround,
  readLifeChange,
  readNote,
  refuseUnsettled,
  settleLifeChanges,
  type Place,
} from './sequence-blocks.js'
import { readMenu } from './sequence-menus.js'
import {
  addMermaidWarnings,
  messageText,
  noticeWarnings,
  participantLabel,
  sequenceLabel,
  warnCutText,
  type Notices,
} from './sequence-text.js'
import { noStyles } from './styles.js'

type Participant = Graph['nodes'][number] & Pick<Part, 'kind'>
type Model = SequenceTree['model']
type Statement = Model['statements'][number]
type Message = Extract<Statement, { kind: 'message' }>

/** A sequence before Relay commands. Participants are nodes and messages are edges. */
export interface SequenceGraph extends Graph {
  type: 'sequence'
  nodes: Participant[]
  sequence: Sequence
  /** Full statement offsets, including the closing end of each block and ground. */
  positions: Map<string, Range>
  locate: Locate
  accessible?: View['accessible']
}

/** A sequence being read, statement by statement in source order. */
export interface Reading {
  source: string
  locate: Locate
  model: Model
  headings: SequenceTree['headings']
  /** Mermaid's messages at every depth, by the ID of their statement. */
  messages: Map<string, Message>
  graph: SequenceGraph
  notices: Notices
  numbers: { next: number; step: number; visible: boolean }
  /** How many items and branches have a key. Messages have an ID of their own. */
  keys: number
  /** The names in `create` and `destroy` lines that no message has followed yet. */
  awaiting: { part: string; range: Span; created: boolean }[]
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
  if (/\p{Cc}/u.test(id))
    fail('E_UNSUPPORTED', range, 'A name can’t hold a tab or a control character.', 'Write a space instead.')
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

function addMessage(reading: Reading, statement: SequenceMessageStmt, { items }: Place) {
  const { graph, locate, source, messages, numbers } = reading
  const { edges } = graph
  const range = locate(statement.range)
  if (edges.length === limits.messages)
    fail('E_LIMIT', range, 'A sequence can have up to 60 messages.', 'Split the explanation.')
  const { from, to, arrow, central, activation } = messages.get(statement.id)!
  settleLifeChanges(reading, from, to)
  const { text: label, range: labelRange } = messageText(source, statement.range, locate)
  const ordinal = edges.filter((edge) => edge.from === from && edge.to === to).length + 1
  const id = linkId(from, to, ordinal)
  const style = arrow.includes('dotted') ? 'dotted' : 'solid'
  const ends = arrowEnds(arrow)
  const number = edges.length
  edges.push({ id, number, from, to, label, labelRange, range, style, weight: 'normal', ...(ends && { ends }) })
  const shown = numbers.visible ? String(numbers.next) : undefined
  graph.positions.set(id, statement.range)
  items.push({ type: 'message', key: id, ...(shown && { number: shown }), ...(central && { central }) })
  if (activation) {
    const on = activation === 'activate'
    items.push({ type: 'busy', key: nextKey(reading, statement.range), part: on ? to : from, on })
  }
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

function readParticipant(reading: Reading, statement: SequenceParticipantStmt, place: Place) {
  const { create, keyword } = statement
  if (keyword !== 'destroy') declare(reading, statement)
  if (create || keyword === 'destroy') readLifeChange(reading, statement, place)
}

function mentionAll(reading: Reading, names: SequenceMessageStmt['children']) {
  for (const { name, range } of names) mention(reading, name, range)
}

/** Reads statements in source order into the block, ground or sequence they are directly in. */
function readStatements(reading: Reading, statements: readonly SequenceStatementNode[], place: Place) {
  for (const statement of statements) readStatement(reading, statement, place)
}

function readStatement(reading: Reading, statement: SequenceStatementNode, place: Place) {
  const { graph, numbers, locate, source, notices } = reading
  const readInside = (children: readonly SequenceStatementNode[], inside: Place) =>
    readStatements(reading, children, inside)
  switch (statement.type) {
    case 'Participant':
      warnCutText(source, statement.range, notices, locate)
      return readParticipant(reading, statement, place)
    case 'Message':
      mentionAll(reading, statement.children)
      warnCutText(source, statement.range, notices, locate)
      return addMessage(reading, statement, place)
    case 'Note':
      mentionAll(reading, statement.children)
      warnCutText(source, statement.range, notices, locate)
      return readNote(reading, statement, place)
    case 'Links':
    case 'Link':
    case 'Properties':
    case 'Details':
      mentionAll(reading, statement.children)
      return readMenu(reading, statement)
    case 'Activation':
      return readActivation(reading, statement, place)
    case 'Fragment':
      return readFragment(reading, statement, place, readInside)
    case 'Rect':
      return readGround(reading, statement, place, readInside)
    case 'Box':
      return readBox(reading, statement, place, readInside)
    case 'Autonumber':
      numbers.visible = statement.visible
      if (statement.start) numbers.next = statement.start
      if (statement.step) numbers.step = statement.step
      return
    case 'Title':
      warnCutText(source, statement.range, notices, locate)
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

/** Lists Mermaid's messages in source order, through every block and rect. */
function messagesIn(statements: readonly Statement[]): Message[] {
  return statements.flatMap((statement) => {
    if (statement.kind === 'message') return [statement]
    if (statement.kind === 'rect') return messagesIn(statement.statements)
    if (statement.kind !== 'fragment') return []
    return statement.sections.flatMap((branch) => messagesIn(branch.statements))
  })
}

/** A participant without an alias is called what its ID says, with any entities decoded. */
function nameParticipants({ source, locate, graph }: Reading) {
  for (const part of graph.nodes) {
    if (part.labelRange) continue
    const { start, end } = part.idRange
    part.label = sequenceLabel(source.slice(start, end), part.idRange, locate).text
  }
}

/**
 * Reads a sequence diagram.
 *
 * @throws An error with a diagnostic at the first statement Mermaid refuses or Relay doesn't draw.
 */
export function readSequence(source: string): SequenceGraph {
  const { document, model, headings, locate } = parseSequence(source)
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
    styles: noStyles(),
    mentions: [],
    sequence: { items: [] },
    positions: new Map(),
    locate,
  }
  const reading: Reading = {
    source,
    locate,
    model,
    headings,
    messages: new Map(messagesIn(model.statements).map((message) => [message.ast, message])),
    graph,
    notices: new Map(),
    numbers: { next: 1, step: 1, visible: false },
    keys: 0,
    awaiting: [],
  }
  readStatements(reading, statements, { items: graph.sequence.items, blocks: 0, depth: 0 })
  refuseUnsettled(reading)
  if (!graph.nodes.length)
    fail('E_SYNTAX', graph.headerRange, 'The sequence has no participants.', 'Add a participant or a message.')
  nameParticipants(reading)
  nameBoxes(graph)
  addMermaidWarnings(model.warnings, reading.notices, locate)
  graph.warnings.push(...noticeWarnings(reading.notices))
  return graph
}
