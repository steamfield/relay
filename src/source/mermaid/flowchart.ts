/** Walks a Mermaid flowchart into the records Relay's commands and views are built from. */
import type {
  FlowChainStmt,
  FlowEdge,
  FlowHeader,
  FlowModel,
  FlowNodeStmt,
  FlowStatementNode,
  FlowSubgraph,
} from '@mermaid-js/diagram-flowchart/language'
import type { Diagnostic, Edge, Part, Span, View } from '../../contract.js'
import { encoded, linkId } from '../../links.js'
import { fail } from '../syntax.mjs'
import { readLink } from './connectors.js'
import { readLabel } from './labels.js'
import { codeOf, locator, parseGraph, type Locate, type Range, type Tree } from './parse.js'
import { readId, readPart, refuseKeyword, type Named } from './parts.js'
import { pictureWarnings, shapeRange, type Pictures } from './shapes.js'
import { readDirection, readPreamble, refuseOtherDiagram } from './preamble.js'

type Node = ReturnType<typeof readPart> & Pick<Part, 'group'>
type Group = Named & { nodes: string[]; generated?: true }
/** What a flowchart says before any Relay command is read. */
export interface Graph {
  /** The title in the front matter, or an empty string. */
  title: string
  /** What the drawing leaves out. */
  warnings: Diagnostic[]
  direction: View['direction']
  headerRange: Span
  /** The header and each statement, in source order. A group is one statement. A range stops at its first line. */
  statements: { range: Span; end: number }[]
  nodes: Node[]
  groups: Group[]
  edges: (Omit<Edge, 'heavy'> & { range: Span; labelRange?: Span })[]
  /** Every place the graph names a part or a group, in source order. */
  mentions: { id: string; range: Span }[]
}
/** A graph being read, statement by statement in source order. */
interface Reading {
  source: string
  /** The source with everything but the diagram blanked. */
  code: string
  /** How much of the source has been read. */
  end: number
  locate: Locate
  model: FlowModel
  /** The IDs Mermaid made parts of. A word that names a link isn't one. */
  parts: Set<string>
  pictures: Pictures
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
    const problem = (error as { diagnostic?: Diagnostic }).diagnostic
    const at = problem?.range?.start
    if (problem?.range && problem.message.startsWith('No such shape:')) {
      const name = shapeRange(source, problem.range, locate)
      if (name) fail('E_SYNTAX', name, problem.message, 'Use a Mermaid shape name such as rect.')
    }
    if (at !== undefined) refuseKeyword(source, at, true, locate)
    throw error
  }
}

/**
 * Marks the source as read up to the end of `range`. Mermaid passes over a word such as a lone `click`
 * without a trace in its tree, so anything left before `range` is refused here.
 */
function advance(reading: Reading, range: Range) {
  const { code, end, locate } = reading
  const stray = /[^\s;&]+/.exec(code.slice(end, range.start))
  if (stray) {
    const start = end + stray.index
    fail(
      'E_UNSUPPORTED',
      locate({ start, end: start + stray[0].length }),
      'Mermaid leaves this text out of the drawing.',
      'Remove it.',
    )
  }
  reading.end = Math.max(end, range.end)
}

/** Adds one mention of a part, and checks it against the earlier ones. */
function addPart(reading: Reading, part: Omit<Node, 'group'>, group?: Group) {
  const { nodes, groups, parts } = reading
  const { id, idRange, declared } = part
  if (!parts.has(id))
    fail('E_UNSUPPORTED', idRange, 'This is the ID of a link, not of a part.', 'Give the part another ID.')
  if (groups.has(id))
    fail('E_UNSUPPORTED', idRange, 'Relay can’t link to a group yet.', 'Connect to a member of the group.')
  const previous = nodes.get(id)
  if (previous && group && previous.group !== group.id)
    fail(
      'E_UNSUPPORTED',
      idRange,
      'Node already occurs outside this group.',
      'Declare group members first and in one group.',
      previous.idRange,
    )
  if (declared && previous?.declared)
    fail(
      'E_CONFLICT',
      idRange,
      'Node already has an explicit declaration.',
      'Keep one explicit declaration.',
      previous.idRange,
    )
  if (!previous && group) group.nodes.push(id)
  if (!previous || declared) nodes.set(id, { ...part, group: group?.id ?? previous?.group ?? null })
  if (nodes.size > limits.nodes) fail('E_LIMIT', idRange, 'Too many nodes.', 'Split the explanation.')
}

/** Adds the next link. A written ID stays its own, and the others count the links between the same parts. */
function addLink(reading: Reading, statement: FlowEdge) {
  const { source, locate, edges, model } = reading
  const { from, to } = statement
  // Mermaid lists the links in the order the tree has them.
  const made = model.edges[edges.length]
  const link = readLink(statement, source, locate)
  const ordinal = edges.filter((edge) => edge.from === from && edge.to === to).length + 1
  edges.push({ id: made.isUserDefinedId ? encoded(made.id) : linkId(from, to, ordinal), from, to, ...link })
  if (edges.length > limits.edges) fail('E_LIMIT', link.range, 'Too many links.', 'Split the explanation.')
}

const placeOf = (child: FlowNodeStmt | FlowEdge) => (child.type === 'Node' ? child.range : child.linkRange)

function readChain(reading: Reading, chain: FlowChainStmt, group?: Group) {
  const { source, locate, mentions } = reading
  // The tree puts a link after the parts on both sides of it. Source order finds the first problem first.
  for (const child of chain.children.toSorted((a, b) => placeOf(a).start - placeOf(b).start)) {
    advance(reading, placeOf(child))
    if (child.type === 'Edge') {
      addLink(reading, child)
      continue
    }
    const part = readPart(child, source, locate, reading.pictures)
    mentions.push({ id: part.id, range: part.idRange })
    addPart(reading, part, group)
  }
}

/** A group can have an explicit ID, share its title as its ID, or take the ID Mermaid assigns it. */
function readGroupHeader({ source, code, locate }: Reading, { range, name, title }: FlowSubgraph): Group {
  const prefix = title && code.slice(range.start, title.range.start)
  const bare = prefix && /^subgraph\s+$/.test(prefix)
  const before = prefix && /^(subgraph\s+)(\S+?)\s*\[\s*$/.exec(prefix)
  if (!title || (!bare && before?.[2] !== name)) {
    const row = locate(range)
    const header = source.slice(row.start, row.end).trimEnd()
    const rest = header.slice('subgraph'.length).trim()
    const start = rest ? row.start + header.lastIndexOf(rest) : row.start
    fail(
      'E_UNSUPPORTED',
      locate({ start, end: row.start + header.length }),
      'Expected a single-level named group.',
      'Use subgraph id[Title] with no nesting.',
    )
  }
  // Mermaid removes the quotes from a bare title but reports it as unquoted text.
  const quoted = bare && source[title.range.start] === '"'
  const label = quoted ? { ...title, type: 'string' as const } : title
  const { text, range: labelRange } = readLabel(label, limits.title, source, locate)
  if (!text) fail('E_UNSUPPORTED', labelRange, 'Relay can’t draw a group without a title.', 'Write a title.')
  const start = before ? range.start + before[1].length : labelRange.start
  const idRange = before ? locate({ start, end: start + name.length }) : labelRange
  const generated = !before && name !== title.text
  const id = generated ? name : readId(name, idRange, 'group', source, locate)
  const end = before ? code.indexOf(']', title.range.end) + 1 : title.range.end
  const header = locate({ start: range.start, end })
  return { id, label: text, nodes: [], idRange, labelRange, range: header, ...(generated && { generated: true }) }
}

function readGroup(reading: Reading, statement: FlowSubgraph) {
  const { groups, nodes, mentions, locate } = reading
  const group = readGroupHeader(reading, statement)
  advance(reading, group.range)
  const previous = groups.get(group.id) ?? nodes.get(group.id)
  if (previous)
    fail('E_UNSUPPORTED', group.idRange, 'Group ID already used.', 'Rename this group.', previous.idRange)
  groups.set(group.id, group)
  if (!group.generated) mentions.push({ id: group.id, range: group.idRange })
  if (groups.size > limits.groups) fail('E_LIMIT', group.range, 'Too many groups.', 'Split the explanation.')

  for (const child of statement.children) readStatement(reading, child, group)
  const end = { start: statement.range.end - 'end'.length, end: statement.range.end }
  advance(reading, end)
  if (!group.nodes.length)
    fail('E_UNSUPPORTED', group.idRange, 'Relay can’t draw an empty group.', 'Put a part in it, or remove it.')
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
  refuseOtherDiagram(codeOf(source), locate)
  const { document, model, code } = parseNamed(source, locate)
  const { title, warnings } = readPreamble(source, locate)
  const reading: Reading = {
    source,
    code,
    end: 0,
    locate,
    model,
    pictures: new Map(),
    parts: new Set(model.vertices.map(({ id }) => id)),
    nodes: new Map(),
    groups: new Map(),
    edges: [],
    mentions: [],
  }
  const [header, ...statements] = document.children as [FlowHeader, ...FlowStatementNode[]]
  advance(reading, header.range)
  const direction = readDirection(header, locate)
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
    title,
    warnings: [...warnings, ...pictureWarnings(reading.pictures)],
    direction,
    headerRange: locate(header.range),
    statements: document.children.map(({ range }) => ({ range: locate(range), end: range.end })),
    nodes,
    groups: [...reading.groups.values()],
    edges: reading.edges,
    mentions: reading.mentions,
  }
}
