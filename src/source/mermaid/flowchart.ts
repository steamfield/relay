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
import { longLabel, stillGraph, storyGraph } from '../../payload/limits.js'
import type { Notice } from '../notices.js'
import { fail } from '../syntax.mjs'
import { addAccessible } from './accessible.js'
import { ignoredWarnings, readClicks, targetsOf, type Ignored } from './clicks.js'
import { readLink, spacerWarnings } from './connectors.js'
import { readEmbed, type Embed } from './embeds.js'
import { readGroupHeader, resolveGroups, type FlowGroup as Group, type GroupMentions } from './groups.js'
import { codeOf, locator, parseGraph, type Locate, type Range, type Tree } from './parse.js'
import { readPart, refuseKeyword } from './parts.js'
import { pictureWarnings, shapeRange, type Pictures } from './shapes.js'
import { refuseOtherDiagram } from './header.js'
import { readDirection, readPreamble } from './preamble.js'
import { warnLong } from './reading.js'
import { readStyles, type WrittenStyles } from './styles.js'

type Node = ReturnType<typeof readPart> & Pick<Part, 'group' | 'href'>
/** What a flowchart says before any Relay command is read. */
export interface Graph extends Pick<View, 'accessible'> {
  /** The title in the front matter, or an empty string. */
  title: string
  /** What the drawing leaves out. */
  warnings: Notice[]
  direction: View['direction']
  headerRange: Span
  /** The header and each statement, in source order. A group is one statement. A range stops at its first line. */
  statements: { range: Span; end: number }[]
  nodes: Node[]
  groups: Group[]
  /** `number` is Mermaid's own, which `linkStyle` uses and which counts `~~~` too. */
  edges: (Omit<Edge, 'heavy' | 'paint'> & { number: number; range: Span; labelRange?: Span })[]
  spacers?: View['spacers']
  styles: WrittenStyles
  /** The diagrams written inside this one, in source order. Only a flowchart holds any. */
  embeds?: Embed[]
  /** Every place the graph names a part or a group, in source order. */
  mentions: { id: string; range: Span }[]
}
/** A graph being read, statement by statement in source order. */
interface Reading extends Pick<View, 'accessible'> {
  limits: typeof stillGraph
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
  groupMentions: GroupMentions
  edges: Graph['edges']
  spacers: NonNullable<Graph['spacers']>
  spacerLabels: Span[]
  embeds: Embed[]
  mentions: Graph['mentions']
}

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
  // Mermaid omits empty description blocks from the tree.
  const gap = code.slice(end, range.start).replace(/\baccDescr\s*\{\s*\}/gi, (text) => ' '.repeat(text.length))
  const stray = /[^\s;&]+/.exec(gap)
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

/** Stop at the first excess token, before reading the rest of the graph. */
function checkCount(count: number, limit: number, what: string, range: Span) {
  if (count <= limit) return
  const message = 'This flowchart can have up to ' + limit + ' ' + what + '.'
  fail('E_LIMIT', range, message, 'Move some parts into another diagram.')
}

/** Adds one mention of a part, and checks it against the earlier ones. */
function addPart(reading: Reading, part: Omit<Node, 'group'>, group?: Group) {
  const { nodes, groupMentions, parts, model } = reading
  const { id, idRange, declared } = part
  if (model.subgraphs.some((g) => g.id === id)) {
    if (part.labelRange) groupMentions.labels.push(part.labelRange)
    return
  }
  if (group) groupMentions.members.push({ id, range: idRange, group: group.id })
  if (!parts.has(id))
    fail('E_UNSUPPORTED', idRange, 'This is the ID of a link, not of a part.', 'Give the part another ID.')
  const previous = nodes.get(id)
  if (declared && previous?.declared)
    fail(
      'E_CONFLICT',
      idRange,
      'Node already has an explicit declaration.',
      'Keep one explicit declaration.',
      previous.idRange,
    )
  if (!previous || declared) nodes.set(id, { ...part, group: null })
  checkCount(nodes.size, reading.limits.parts, 'parts', idRange)
}

/** Adds the next link. A written ID stays its own, and the others count the links between the same parts. */
function addLink(reading: Reading, statement: FlowEdge) {
  const { source, locate, edges, spacers, model } = reading
  const { from, to } = statement
  // Mermaid lists the links in the order the tree has them.
  const number = edges.length + spacers.length
  const made = model.edges[number]
  if (made.stroke === 'invisible') {
    const length = made.length ?? 1
    spacers.push({ from, to, length: length >= 3 ? 3 : length === 2 ? 2 : 1 })
    if (statement.label) reading.spacerLabels.push(locate(statement.label.range))
    // Spacers don't use up the drawn links, but each one costs the layout as much.
    checkCount(spacers.length, reading.limits.links, 'invisible links', locate(statement.linkRange))
    return
  }
  const link = readLink(statement, source, locate)
  if (from === to && model.subgraphs.some((g) => g.id === from))
    fail('E_UNSUPPORTED', link.range, 'A group can’t link to itself.', 'Link to a part in the group instead.')
  const ordinal = edges.filter((edge) => edge.from === from && edge.to === to).length + 1
  const id = made.isUserDefinedId ? encoded(made.id) : linkId(from, to, ordinal)
  edges.push({ id, number, from, to, ...link })
  checkCount(edges.length, reading.limits.links, 'links', link.range)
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

function readGroup(reading: Reading, statement: FlowSubgraph, parent?: Group) {
  const { groups, mentions } = reading
  const group = readGroupHeader(reading, statement)
  advance(reading, group.range)
  const previous = groups.get(group.id)
  if (previous)
    fail('E_UNSUPPORTED', group.idRange, 'Group ID already used.', 'Rename this group.', previous.idRange)
  if (parent) group.parent = parent.id
  groups.set(group.id, group)
  if (!group.generated) mentions.push({ id: group.id, range: group.idRange })
  checkCount(groups.size, reading.limits.groups, 'groups', group.range)

  for (const child of statement.children) readStatement(reading, child, group)
  const end = { start: statement.range.end - 'end'.length, end: statement.range.end }
  advance(reading, end)
}

function readEmbedded(reading: Reading, statement: Extract<FlowStatementNode, { type: 'Embed' }>, group?: Group) {
  const { source, locate, embeds, mentions } = reading
  advance(reading, statement.range)
  const embed = readEmbed(statement, source, locate)
  const { body, ...part } = embed
  embeds.push(embed)
  mentions.push({ id: part.id, range: part.idRange })
  addPart(reading, { ...part, shape: 'square', declared: true }, group)
}

/** Statements about parts and links that stand elsewhere. They are read once the whole graph is. */
const about = new Set(['Style', 'ClassDef', 'Class', 'LinkStyle', 'Click'])

function readStatement(reading: Reading, statement: FlowStatementNode, group?: Group) {
  const { source, locate } = reading
  if (statement.type === 'Chain') return readChain(reading, statement, group)
  if (statement.type === 'Subgraph') return readGroup(reading, statement, group)
  if (statement.type === 'Direction' && group) return advance(reading, statement.range)
  if (statement.type === 'Embed') return readEmbedded(reading, statement, group)
  const { type, range } = statement
  if (type === 'AccTitle' || type === 'AccDescr') {
    addAccessible(reading, { type, range }, source, locate)
    return advance(reading, range)
  }
  refuseKeyword(source, statement.range.start, false, locate)
  if (about.has(statement.type)) {
    const { start, end } = statement.range
    // A class goes to the link when a link and a part share a name.
    const isLink = (id: string) => reading.model.edges.some((edge) => edge.isUserDefinedId && edge.id === id)
    for (const { id, ...range } of targetsOf(statement, source))
      if (statement.type !== 'Class' || !isLink(id)) reading.mentions.push({ id, range: locate(range) })
    // Without a tooltip Mermaid ends the range before the closing parenthesis, or before both.
    const tail = statement.type === 'Click' && statement.callback && /^(?:\([ \t]*)?\)/.exec(source.slice(end))
    return advance(reading, { start, end: tail ? end + tail[0].length : end })
  }
  fail(
    'E_UNSUPPORTED',
    locate(statement.range),
    'Mermaid graph feature is outside the subset.',
    'Remove the rule or use Mermaid directly.',
  )
}

/**
 * Reads a flowchart. It lists what Relay draws, and refuses everything else.
 * One without a story can be larger, because nobody has to follow it step by step.
 *
 * @throws An error with a `diagnostic` at the exact token Relay can't draw.
 */
export function readFlowchart(source: string, { story }: { story: boolean }): Graph {
  const locate = locator(source)
  refuseOtherDiagram(codeOf(source), locate)
  const tree = parseNamed(source, locate)
  const { document, model, code } = tree
  const { title, warnings } = readPreamble(source, locate)
  const reading: Reading = {
    limits: story ? storyGraph : stillGraph,
    source,
    code,
    end: 0,
    locate,
    model,
    pictures: new Map(),
    parts: new Set(model.vertices.map(({ id }) => id)),
    nodes: new Map(),
    groups: new Map(),
    groupMentions: { labels: [], members: [] },
    edges: [],
    spacers: [],
    spacerLabels: [],
    embeds: [],
    mentions: [],
  }
  const [header, ...statements] = document.children as [FlowHeader, ...FlowStatementNode[]]
  advance(reading, header.range)
  const direction = readDirection(header, locate)
  for (const statement of statements) readStatement(reading, statement)
  advance(reading, { start: source.length, end: source.length })

  const ignored: Ignored = new Map()
  const styles = readStyles(tree, source, ignored)
  const addresses = readClicks(tree, source, ignored)
  const nodes = [...reading.nodes.values()].map((node) => {
    const href = addresses.get(node.id)
    return href ? { ...node, href } : node
  })
  const groups = [...reading.groups.values()]
  const named = new Set([...nodes, ...groups.filter((group) => !group.generated)].map(({ id }) => id))
  warnings.push(...spacerWarnings(reading.spacerLabels))
  warnings.push(...resolveGroups(model, groups, nodes, reading.groupMentions))
  if (!nodes.length) fail('E_SYNTAX', locate(header.range), 'Graph has no nodes.', 'Declare a node.')
  const headerRange = locate(header.range)
  if (nodes.length > storyGraph.parts) {
    const message = () => 'This diagram has ' + nodes.length + ' parts.'
    const repair = 'Move some of them inside another part.'
    warnings.push({ code: 'W_CROWDED', places: [headerRange], message, repair })
  }
  const long = nodes.find(({ label }) => [...label].length > longLabel)
  if (long)
    fail(
      'E_LIMIT',
      long.idRange,
      'The node title exceeds ' + longLabel + ' code points.',
      'Give the node a shorter explicit label.',
    )
  warnLong(warnings, nodes, 'part name')
  return {
    title,
    ...(reading.accessible && { accessible: reading.accessible }),
    warnings: [...warnings, ...pictureWarnings(reading.pictures), ...ignoredWarnings(ignored)],
    direction,
    headerRange,
    statements: document.children.map(({ range }) => ({ range: locate(range), end: range.end })),
    nodes,
    groups,
    edges: reading.edges,
    ...(reading.spacers.length && { spacers: reading.spacers }),
    styles,
    embeds: reading.embeds,
    // A style can name a link, or something that isn't there.
    mentions: reading.mentions.filter(({ id }) => named.has(id)),
  }
}
