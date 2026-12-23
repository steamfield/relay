/** Reads tables, fields, relationships and groups from a Mermaid ER diagram. */
import { ErTokenKind, erTokens } from '@mermaid-js/diagram-er/language'
import type {
  ErAttribute, ErAttributeNode, ErEntityNode, ErModel, ErRelationshipNode,
  ErStatementNode, ErSubgraphNode,
} from '@mermaid-js/diagram-er/language'
import { oneLine, type Part, type Row } from '../../contract.js'
import { groupsAround } from '../../groups.js'
import { linkId } from '../../links.js'
import { erLimits, mostRows } from '../../payload/limits.js'
import { endWords } from '../../table-words.js'
import { fail } from '../syntax.mjs'
import { addAccessible } from './accessible.js'
import type { Graph } from './flowchart.js'
import { parseEr, type Locate, type Range } from './parse.js'
import { checkCount, mention, notices, readText, resolveMembership, tableGraph, tableWarnings } from './reading.js'
import { readSimpleStyles, tableStyles } from './simple-styles.js'

/** An ER diagram before Relay commands. Tables are nodes with one section of fields, and subgraphs are groups. */
export interface ErGraph extends Graph {
  type: 'er'
  nodes: (Graph['nodes'][number] & Pick<Part, 'sections'>)[]
  anyDirection?: true
}

interface Reading {
  source: string
  locate: Locate
  graph: ErGraph
  titles: Map<number, Range>
  model: ErModel
  warnings: Parameters<typeof notices>[0]
  fields: Map<string, ErAttributeNode>
  aliases: Map<string, Range>
  tables: Map<string, ErEntityNode>
}

function insideQuotes(source: string, { start, end }: Range) {
  return source[start] === '"' ? { start: start + 1, end: end - 1 } : { start, end }
}

const keyNames = { PK: 'primary', FK: 'foreign', UK: 'unique' } as const

function field({ source, locate, fields }: Reading, attribute: ErAttribute, index: number): Row {
  const { range, nameRange } = fields.get(attribute.id)!
  checkCount(index + 1, mostRows, 'fields in one table', locate(range))
  const typeRange = { start: range.start, end: range.start + attribute.type.length }
  // A row is one line, and its comment is a sentence in the text version.
  const lineOf = (text: string, at: Range, most?: number) => oneLine(readText(text, at, locate, most).text)
  const type = lineOf(attribute.type, typeRange)
  const name = lineOf(attribute.name, nameRange)
  const written = attribute.keys.map((key) => key.toUpperCase())
  const keys = Object.entries(keyNames).flatMap(([key, meaning]) => written.includes(key) ? [meaning] : [])
  const comment = attribute.comment && lineOf(attribute.comment, {
    start: source.indexOf('"', nameRange.end) + 1, end: range.end - 1,
  }, 200)
  return { name, type, ...(keys.length && { keys }), ...(comment && { comment }) }
}

/** Mermaid leaves a table out without a word when a group has the same name. */
function recordTable({ tables, aliases, fields, model, locate }: Reading, node: ErEntityNode) {
  const isTable = node.alias || node.blockRange
  if (isTable && model.subgraphs.some(({ name }) => name === node.name))
    fail('E_UNSUPPORTED', locate(node.nameRange), 'A table and a group have the same ID.', 'Rename one of them.')
  if (!tables.has(node.name)) tables.set(node.name, node)
  if (node.alias && node.aliasRange && !aliases.has(node.name)) aliases.set(node.name, node.aliasRange)
  for (const child of node.children ?? []) fields.set(child.id, child)
}

function parentOf(model: ErModel, id: string) {
  return model.subgraphs.find((group) => group.members.includes(id))?.name
}

function readTables(reading: Reading) {
  const { graph, model, source, locate, tables, aliases } = reading
  for (const { name: id, alias, attributes } of model.entities) {
    const idRange = locate(tables.get(id)!.nameRange)
    checkCount(graph.nodes.length + 1, erLimits.parts, 'tables', idRange)
    const at = aliases.get(id)
    const title = at && readText(alias, insideQuotes(source, at), locate)
    const label = title?.text || readText(id, idRange, locate).text
    if (!label) fail('E_UNSUPPORTED', idRange, 'A table needs a name.', 'Give the table a name or alias.')
    const rows = attributes.map((attribute, index) => field(reading, attribute, index))
    graph.nodes.push({
      id, label, idRange, range: idRange, declared: true, shape: 'square', group: parentOf(model, id) ?? null,
      ...(title?.text && { labelRange: title.range }),
      ...(rows.length && { sections: [{ kind: 'fields', rows }] }),
    })
  }
}

const marks = {
  onlyOne: 'one', zeroOrOne: 'maybe', zeroOrMore: 'any', oneOrMore: 'some', mdParent: 'none',
} as const

function readLink({ source, graph: { edges }, model, locate, warnings }: Reading, node: ErRelationshipNode) {
  const range = locate(node.range)
  checkCount(edges.length + 1, erLimits.links, 'links', range)
  const relationship = model.relationships[edges.length]
  const { from, to } = node
  const ordinal = edges.filter((edge) => edge.from === from && edge.to === to).length + 1
  const id = linkId(from, to, ordinal)
  const left = marks[relationship.from.cardinality]
  const right = marks[relationship.to.cardinality]
  if (left === 'none' || right === 'none') {
    const start = left === 'none' ? node.relRange.start : node.relRange.end - 1
    warnings.push({
      code: 'PARENT', range: { start, end: start + 1 }, message: 'Relay leaves the end marked u plain.',
      repair: 'Write how many records can go here, or keep u for Mermaid.',
    })
  }
  const words = {
    ...(left !== 'none' && { from: endWords[left] }),
    ...(right !== 'none' && { to: endWords[right] }),
  }
  if (from === to && model.subgraphs.some(({ name }) => name === from))
    fail('E_UNSUPPORTED', range, 'A group can’t link to itself.', 'Link to a table in the group instead.')
  const label = readText(node.label, insideQuotes(source, node.labelRange), locate)
  edges.push({
    id, number: edges.length, from, to, range, style: relationship.identifying ? 'solid' : 'dotted',
    weight: 'normal', label: label.text, labelRange: label.range, ends: { from: left, to: right },
    ...((words.from || words.to) && { endWords: words }),
  })
}

/** Brackets inside quotes belong to the title. Mermaid's end token includes any comments below it. */
function groupRanges(source: string, model: ErModel) {
  const titles = new Map<number, Range>()
  const ends = new Map<number, number>()
  if (!model.subgraphs.length) return { titles, ends }
  const tokens = erTokens(source)
  let open = 0
  for (const [index, { kind, range }] of tokens.entries()) {
    if (kind === ErTokenKind.Sqs) open = index
    if (kind === ErTokenKind.Sqe) {
      const start = tokens[open + 1].range.start
      const end = tokens[index - 1].range.end
      titles.set(tokens[open - 1].range.end, insideQuotes(source, { start, end }))
    }
    if (kind === ErTokenKind.End) ends.set(range.end, range.start + 'end'.length)
  }
  return { titles, ends }
}

function readGroup({ graph, model, locate, titles }: Reading, node: ErSubgraphNode) {
  const { name: id, nameRange } = node
  const idRange = locate(nameRange)
  if (graph.groups.some((group) => group.id === id))
    fail('E_UNSUPPORTED', idRange, 'Two groups have the same ID.', 'Give this group another ID.')
  checkCount(graph.groups.length + 1, erLimits.groups, 'groups', idRange)
  const group = model.subgraphs.find((group) => group.name === id)!
  const parent = parentOf(model, id)
  if (parent === id || (parent && groupsAround(graph.groups, parent).includes(id)))
    fail('E_UNSUPPORTED', idRange, 'A group can’t contain itself.', 'Give the group a separate ID.')
  const labelRange = locate(titles.get(nameRange.end) ?? nameRange)
  const label = oneLine(readText(group.title || id, labelRange, locate).text)
  graph.groups.push({
    id, idRange, label, labelRange, range: locate(node.range), nodes: [], parent, direction: group.direction,
  })
}

/** Visits a relationship's two names separately, since each can have its own colors. */
function* statementsIn(nodes: ErStatementNode[]): Generator<ErStatementNode> {
  for (const node of nodes) {
    yield node
    if (node.type === 'Subgraph' || node.type === 'Relationship') yield* statementsIn(node.children)
  }
}

function readStatements(reading: Reading, nodes: ErStatementNode[]) {
  const { source, graph, locate } = reading
  for (const node of nodes) {
    const { type, range } = node
    switch (type) {
      case 'Entity':
        recordTable(reading, node)
        break
      case 'Relationship':
        readLink(reading, node)
        break
      case 'Subgraph':
        readGroup(reading, node)
        break
      case 'AccTitle':
      case 'AccDescr':
        addAccessible(graph, { type, range }, source, locate)
        break
    }
  }
  readTables(reading)
  resolveMembership(graph)
  if (!graph.nodes.length)
    fail('E_SYNTAX', graph.headerRange, 'The diagram has no tables.', 'Add a table or a relationship.')
}

/**
 * Reads an ER diagram.
 * @throws An error with a diagnostic at the first statement Mermaid refuses or Relay doesn't draw.
 */
export function readEr(source: string): ErGraph {
  const { document, model, symbols, locate } = parseEr(source)
  const { titles, ends } = groupRanges(source, model)
  const graph: ErGraph = {
    ...tableGraph(source, locate, document.children, model.direction, ends), type: 'er',
  }
  const reading: Reading = {
    source, graph, locate, model, titles, warnings: [...model.warnings],
    fields: new Map(), aliases: new Map(), tables: new Map(),
  }
  for (const { kind, name, range } of symbols)
    if (kind === 'entity' || kind === 'subgraph') mention(graph, name, locate(range))
  const nodes = [...statementsIn(document.children)]
  readStatements(reading, nodes)
  readSimpleStyles(graph, tableStyles(nodes, symbols, source, locate, 'class'), source, locate)
  tableWarnings(graph, reading.warnings, locate, 'tables', graph.nodes.length)
  return graph
}
