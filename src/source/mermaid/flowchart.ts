/** Walks a Mermaid flowchart into the records Relay's commands and views are built from. */
import type {
  FlowChainStmt,
  FlowModelEdge,
  FlowStatementNode,
  FlowSubgraph,
} from '@mermaid-js/diagram-flowchart/language'
import type { Edge, Part, Span, View } from '../../contract.js'
import { linkId } from '../../links.js'
import { fail, plain } from '../syntax.mjs'
import { readLink } from './connectors.js'
import { locator, parseGraph, withoutComments, type Locate, type Range, type Tree } from './parse.js'
import { readId, readPart, refuseKeyword, type Named } from './parts.js'
import { readDirection, refusePreamble } from './preamble.js'

type Node = Named & Pick<Part, 'shape' | 'group'>
type Group = Named & { nodes: string[] }
/** What a flowchart says before any Relay command is read. */
export interface Graph {
  direction: View['direction']
  headerRange: Span
  nodes: Node[]
  groups: Group[]
  edges: (Omit<Edge, 'heavy'> & { range: Span; labelRange?: Span })[]
  /** Every place the graph names a part or a group, in source order. */
  mentions: { id: string; range: Span }[]
}
/** A graph being read, statement by statement in source order. */
interface Reading {
  source: string
  /** The source with its comments blanked. */
  code: string
  /** How much of the source has been read. */
  end: number
  locate: Locate
  links: Map<string, FlowModelEdge>
  nodes: Map<string, Node>
  groups: Map<string, Group>
  edges: Graph['edges']
  mentions: Graph['mentions']
}

const limits = { nodes: 24, edges: 40, groups: 6, title: 80 }

/** Parses the graph, and explains a keyword used as an ID better than Mermaid's own error does. */
function parseNamed(source: string, locate: Locate): Tree {
  try {
    return parseGraph(source)
  } catch (error) {
    const at = (error as { diagnostic?: { range: Range } }).diagnostic?.range.start
    if (at !== undefined) refuseKeyword(source, at, true, locate)
    throw error
  }
}

/**
 * Marks the source as read up to the end of `range`. Mermaid's tree leaves out a `;` and a directive in
 * the middle of a line, so anything left between two statements is refused here.
 */
function advance(reading: Reading, range: Range) {
  const { code, end, locate } = reading
  const skipped = code.slice(end, range.start)
  const stray = /[^\s;]+|;/.exec(skipped)
  const start = stray ? end + stray.index : range.start
  const sameLine = end > 0 && range.end > range.start && !skipped.includes('\n')
  if (stray || sameLine)
    fail(
      'E_UNSUPPORTED',
      locate({ start, end: stray ? start + stray[0].length : range.end }),
      'Relay reads one statement per line.',
      'Put each statement on its own line, with nothing after it.',
    )
  reading.end = range.end
}

/** Adds one mention of a part, and checks it against the earlier ones. */
function addPart(reading: Reading, part: Omit<Node, 'group'>, group?: Group) {
  const { nodes, groups } = reading
  const { id, idRange, labelRange } = part
  if (groups.has(id))
    fail('E_REFERENCE', idRange, 'Group used as a node.', 'Connect to a member of the group.')
  const previous = nodes.get(id)
  if (previous && group && previous.group !== group.id)
    fail(
      'E_CONFLICT',
      idRange,
      'Node already occurs outside this group.',
      'Declare group members first and in one group.',
      previous.idRange,
    )
  if (labelRange && previous?.labelRange)
    fail(
      'E_CONFLICT',
      idRange,
      'Node already has an explicit declaration.',
      'Keep one explicit declaration.',
      previous.idRange,
    )
  if (!previous && group) group.nodes.push(id)
  if (!previous || labelRange) nodes.set(id, { ...part, group: group?.id ?? previous?.group ?? null })
  if (nodes.size > limits.nodes) fail('E_LIMIT', idRange, 'Too many nodes.', 'Split the explanation.')
}

function addLink(reading: Reading, link: Omit<Graph['edges'][number], 'id'>) {
  const { edges } = reading
  const { from, to, range } = link
  const previous = edges.find((edge) => edge.from === from && edge.to === to)
  if (from === to || previous)
    fail(
      'E_CONFLICT',
      range,
      'Self-link or duplicate directed link.',
      'Connect different nodes once per direction.',
      previous?.range,
    )
  edges.push({ id: linkId(from, to), ...link })
  if (edges.length > limits.edges) fail('E_LIMIT', range, 'Too many links.', 'Split the explanation.')
}

function readChain(reading: Reading, chain: FlowChainStmt, group?: Group) {
  const { source, locate, links, mentions } = reading
  const parts = chain.children.filter((child) => child.type === 'Node')
  const edges = chain.children.filter((child) => child.type === 'Edge')
  advance(reading, { start: parts[0].range.start, end: parts[parts.length - 1].range.end })
  for (const [index, node] of parts.entries()) {
    const before = parts[index - 1]
    const between = before && { start: before.range.end, end: node.range.start }
    const link = between && readLink(links.get(edges[index - 1]?.edgeId), source, between, locate)
    const part = readPart(node, source, locate)
    mentions.push({ id: part.id, range: part.idRange })
    addPart(reading, part, group)
    if (link) addLink(reading, { from: before.name, to: part.id, ...link })
  }
}

/** Reads `subgraph id[Title]`, and refuses every other way to open a group. */
function readGroupHeader({ source, locate }: Reading, statement: Range): Group {
  const row = locate(statement)
  const header = source.slice(row.start, row.end).trimEnd()
  const named = /^(subgraph[ \t]+)([^\s[\]"]+)\[([^[\]]+)\]$/.exec(header)
  if (!named) {
    const rest = header.slice('subgraph'.length).trim()
    const start = rest ? row.start + header.lastIndexOf(rest) : row.start
    fail(
      'E_UNSUPPORTED',
      locate({ start, end: row.start + header.length }),
      'Expected a single-level named group.',
      'Use subgraph id[Title] with no nesting.',
    )
  }
  const [, keyword, name, title] = named
  const idAt = { start: row.start + keyword.length, end: row.start + keyword.length + name.length }
  const id = readId(source, idAt, 'group', locate)
  const labelRange = locate({ start: idAt.end + 1, end: idAt.end + 1 + title.length })
  const label = plain(title, labelRange, limits.title)
  const range = locate({ start: row.start, end: row.start + header.length })
  return { id, label, nodes: [], idRange: locate(idAt), labelRange, range }
}

function readGroup(reading: Reading, statement: FlowSubgraph) {
  const { groups, nodes, mentions, locate } = reading
  const group = readGroupHeader(reading, statement.range)
  advance(reading, { start: group.range.start, end: group.range.end })
  const previous = groups.get(group.id) ?? nodes.get(group.id)
  if (previous)
    fail('E_CONFLICT', group.idRange, 'Group ID already used.', 'Rename this group.', previous.idRange)
  groups.set(group.id, group)
  mentions.push({ id: group.id, range: group.idRange })
  if (groups.size > limits.groups) fail('E_LIMIT', group.range, 'Too many groups.', 'Split the explanation.')

  for (const child of statement.children) readStatement(reading, child, group)
  const end = { start: statement.range.end - 'end'.length, end: statement.range.end }
  advance(reading, end)
  if (!group.nodes.length) fail('E_SYNTAX', locate(end), 'Empty group.', 'Declare at least one member.')
}

function readStatement(reading: Reading, statement: FlowStatementNode, group?: Group) {
  const { source, locate } = reading
  if (statement.type === 'Chain') return readChain(reading, statement, group)
  if (statement.type === 'Subgraph' && !group) return readGroup(reading, statement)
  if (statement.type === 'Subgraph')
    fail(
      'E_UNSUPPORTED',
      locate(statement.range),
      'Expected a single-level named group.',
      'Use subgraph id[Title] with no nesting.',
    )
  refuseKeyword(source, statement.range.start, false, locate)
  fail(
    'E_UNSUPPORTED',
    locate(statement.range),
    'Mermaid graph feature is outside the subset.',
    'Remove the rule or use Mermaid directly.',
  )
}

/**
 * Reads a flowchart. It lists what Relay draws, and refuses everything else.
 *
 * @throws An error with a `diagnostic` at the exact token Relay can't draw.
 */
export function readFlowchart(source: string): Graph {
  const locate = locator(source)
  refusePreamble(source, locate)
  const { document, model } = parseNamed(source, locate)
  const reading: Reading = {
    source,
    code: withoutComments(source),
    end: 0,
    locate,
    links: new Map(model.edges.map((edge) => [edge.id, edge])),
    nodes: new Map(),
    groups: new Map(),
    edges: [],
    mentions: [],
  }
  const [header, ...statements] = document.children
  advance(reading, header.range)
  const direction = readDirection(source, header.range, locate)
  for (const statement of statements) readStatement(reading, statement)
  advance(reading, { start: source.length, end: source.length })

  const nodes = [...reading.nodes.values()]
  if (!nodes.length) fail('E_SYNTAX', locate(header.range), 'Graph has no nodes.', 'Declare a node.')
  const long = nodes.find(({ label }) => [...label].length > limits.title)
  if (long)
    fail(
      'E_LIMIT',
      long.idRange,
      'The node title exceeds 80 code points.',
      'Give the node a shorter explicit label.',
    )
  return {
    direction,
    headerRange: locate(header.range),
    nodes,
    groups: [...reading.groups.values()],
    edges: reading.edges,
    mentions: reading.mentions,
  }
}
