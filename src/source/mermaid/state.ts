/** Walks a Mermaid state diagram into the records Relay's commands and views are built from. */
import type {
  StateCompositeStmt, StateModel, StateRegionNode, StateStatementNode,
  StateStmt, StateTransitionStmt,
} from '@mermaid-js/diagram-state/language'
import { oneLine, type Mark, type Part, type Span } from '../../contract.js'
import { linkId } from '../../links.js'
import { groupLevels, storyGraph } from '../../payload/limits.js'
import { inOrder } from '../notices.js'
import { fail } from '../syntax.mjs'
import type { Graph } from './flowchart.js'
import { addAccessible } from './accessible.js'
import { readStateEmbed } from './embeds.js'
import { parseState, type Locate, type Range } from './parse.js'
import { readPreamble } from './preamble.js'
import {
  afterColon, checkCount, mention, notices, readText, resolveMembership, writtenText,
} from './reading.js'
import { mentionTargets, readSimpleStyles } from './simple-styles.js'
import {
  addRegion, checkGeneratedIds, checkRegions, lostMark, markFace, namedMark, recordDot, stateScopes, type Dots,
} from './state-marks.js'
import { addNote, noteTarget } from './state-notes.js'
import { noStyles } from './styles.js'

type Node = Graph['nodes'][number] & Pick<Part, 'mark' | 'attached'> & { subtitle?: string }
type Label = ReturnType<typeof readText>
interface Names {
  quoted?: Label
  descriptions: Label[]
}

/** A state diagram before Relay commands. States and marks are nodes, composite states groups. */
export interface StateGraph extends Graph {
  type: 'state'
  nodes: Node[]
  anyDirection?: true
}

const still = { parts: 30, marks: 20, links: 60, groups: 16 }
const playing = { ...storyGraph, marks: 16 }

interface Reading extends ReturnType<typeof stateScopes> {
  source: string
  locate: Locate
  graph: StateGraph
  limits: typeof still
  model: StateModel
  names: Map<string, Names>
  dots: Dots
  lost: Parameters<typeof notices>[0]
  parts: number
  marks: number
}

function unsupported({ source, locate }: Reading, { start, end }: Range) {
  const token = /^(?:\w+|:::|--|.)/.exec(source.slice(start, end))![0]
  fail(
    'E_UNSUPPORTED', locate({ start, end: start + token.length }),
    'Relay can’t draw ' + token + ' in a state diagram yet.', 'Remove it or use Mermaid directly.',
  )
}

function describe({ source, locate, names }: Reading, statement: StateStmt | StateCompositeStmt) {
  const { name, description, nameRange, range } = statement
  if (!description) return
  const labels = names.get(name) ?? { descriptions: [] }
  names.set(name, labels)
  if (range.start < nameRange.start) {
    const start = source.indexOf('"', range.start) + 1
    const end = source.lastIndexOf('"', nameRange.start)
    labels.quoted ??= writtenText(source, { start, end }, locate)
    // Mermaid joins a quoted name and a description on the same line with a colon.
    if (statement.type === 'Composite' || range.end === nameRange.end) return
    const at = afterColon(source, nameRange.end, range.end)
    labels.descriptions.push(writtenText(source, at, locate))
  } else {
    const after = statement.type === 'State' && statement.className
      ? source.indexOf(':::', nameRange.end) + ':::'.length
      : nameRange.end
    const at = afterColon(source, after, range.end)
    labels.descriptions.push(readText(description, at, locate))
  }
}

function giveNames({ graph, names, locate }: Reading) {
  for (const part of [...graph.nodes, ...graph.groups]) {
    if ('nodes' in part ? part.region : part.mark || part.attached) continue
    const { quoted, descriptions = [] } = names.get(part.id) ?? {}
    const name = quoted ?? (descriptions.length === 1 ? descriptions[0] : undefined)
    const label = name?.text || readText(part.id, part.idRange, locate).text
    // A heading is one line.
    part.label = 'nodes' in part ? oneLine(label) : label
    part.labelRange = name?.range
    if ('nodes' in part || (!quoted && name)) continue
    let subtitle = ''
    for (const { text, range } of descriptions) {
      subtitle = subtitle ? subtitle + ' ' + text : text
      if ([...subtitle].length > 80)
        fail('E_LIMIT', range, 'A state subtitle can have up to 80 characters.', 'Shorten the descriptions.')
    }
    part.subtitle = subtitle
  }
}

function addNode(reading: Reading, id: string, idRange: Span, group?: string, mark?: Mark) {
  const { graph, limits } = reading
  if (graph.nodes.some((node) => node.id === id)) return
  if (mark) checkCount(++reading.marks, limits.marks, 'marks and notes', idRange)
  else checkCount(++reading.parts, limits.parts, 'states', idRange)
  graph.nodes.push({
    id, idRange, range: idRange, declared: true, group: group ?? null,
    ...(mark ? markFace(mark) : { shape: 'round', label: id }),
  })
}

function readStateId(reading: Reading, state: StateStmt, scope?: string, side: 'start' | 'end' = 'start') {
  const { graph, locate, source, states } = reading
  const { name, nameRange, pseudo, declaredOnly } = state
  const idRange = locate(nameRange)
  if (name === '[*]') {
    const id = recordDot(graph, reading.dots, side, scope)
    addNode(reading, id, idRange, scope, side)
    return id
  }
  mention(graph, name, idRange)
  if (declaredOnly) return name
  const made = states.get(name)
  if (!made) fail('E_UNSUPPORTED', idRange, 'Mermaid leaves this state out.', 'Give the state another ID.')
  describe(reading, state)
  const mark = namedMark(made.kind, state)
  if (pseudo && !mark) reading.lost.push(lostMark(source, state, made.ast === state.id))
  if (made.kind !== 'composite') addNode(reading, name, idRange, made.parent, mark)
  return name
}

function readTransition(reading: Reading, statement: StateTransitionStmt, scope?: string) {
  const { graph: { edges }, limits, source, locate } = reading
  const { children: [left, right], label } = statement
  const from = readStateId(reading, left, scope)
  const to = readStateId(reading, right, scope, 'end')
  const range = locate(statement.range)
  checkCount(edges.length + 1, limits.links, 'links', range)
  const ordinal = edges.filter((edge) => edge.from === from && edge.to === to).length + 1
  const id = linkId(from, to, ordinal)
  const words = label
    ? readText(label, afterColon(source, right.range.end, statement.range.end), locate)
    : undefined
  edges.push({
    id, number: edges.length, from, to, range, style: 'solid', weight: 'normal',
    label: words?.text ?? '', labelRange: words?.range,
  })
}

function readComposite(reading: Reading, statement: StateCompositeStmt, depth: number) {
  const { graph, locate, limits, states } = reading
  const { name: id, nameRange, children } = statement
  const idRange = locate(nameRange)
  mention(graph, id, idRange)
  checkCount(depth, groupLevels, 'levels of groups', idRange)
  describe(reading, statement)
  if (!graph.groups.some((group) => group.id === id)) {
    checkCount(graph.groups.length + 1, limits.groups, 'groups', idRange)
    const made = states.get(id)
    graph.groups.push({
      id, idRange, range: locate(statement.range), label: id, nodes: [],
      parent: made?.parent, direction: made?.dir,
    })
  }
  for (const child of children) readStatement(reading, child, depth, id)
}

function readStatement(
  reading: Reading, statement: StateStatementNode | StateRegionNode, depth: number, scope?: string,
) {
  const { graph, source, locate } = reading
  const { type, range } = statement
  switch (type) {
    case 'Embed': {
      const embed = readStateEmbed(statement, source, locate)
      graph.embeds ??= []
      graph.embeds.push(embed)
      readStateId(reading, { ...statement, type: 'State', range: statement.nameRange }, scope)
      if (embed.labelRange)
        reading.names.set(embed.id, { quoted: { text: embed.label, range: embed.labelRange }, descriptions: [] })
      return
    }
    case 'State': return readStateId(reading, statement, scope)
    case 'Composite': return readComposite(reading, statement, depth + 1)
    case 'Transition': return readTransition(reading, statement, scope)
    case 'Region': {
      const id = addRegion(graph, reading.regions, statement, locate, reading.limits.groups)
      for (const child of statement.children) readStatement(reading, child, id ? depth + 1 : depth, id ?? scope)
      return
    }
    case 'Class':
    case 'Style':
    case 'Click': return mentionTargets(graph, statement, source, locate)
    case 'AccTitle':
    case 'AccDescr':
      return addAccessible(graph, { type, range }, source, locate)
    case 'ClassDef':
    case 'Divider':
    case 'Direction':
    case 'Scale':
    case 'HideEmpty': return
    case 'Note': {
      if (statement.floating) return
      readStateId(reading, noteTarget(statement), scope)
      const warning = addNote(graph, statement, source, locate)
      if (warning) reading.lost.push(warning)
      else checkCount(++reading.marks, reading.limits.marks, 'marks and notes', locate(range))
      return
    }
  }
  unsupported(reading, range)
}

function addWarnings({ graph, locate, model, lost, parts }: Reading) {
  const warnings = model.warnings.map((warning) => {
    if (warning.code !== 'STATE_NOT_DRAWN') return warning
    const { start, end } = warning.range
    const name = graph.mentions.find(({ range }) => range.start >= start && range.end <= end)
    return {
      code: warning.code, range: name?.range ?? warning.range,
      message: 'Mermaid leaves out states declared with just state and an ID.',
      repair: 'Use the ID on its own or in a link.',
    }
  })
  const folded = model.states.flatMap(({ id, folded }) => folded ? {
    code: 'FOLDED', range: graph.mentions.findLast((mention) => mention.id === id)!.range,
    message: 'Relay draws a state the same way with and without view: collapsed.',
    repair: 'Remove the setting, or keep it for Mermaid.',
  } : [])
  graph.warnings.push(...notices([...warnings, ...lost, ...folded], locate))
  if (parts > playing.parts)
    graph.warnings.push({
      code: 'W_CROWDED', places: [graph.headerRange], message: () => 'This diagram has ' + parts + ' states.',
      repair: 'Move some states into another diagram.',
    })
  graph.warnings = inOrder(graph.warnings)
}

/** Mermaid counts the comments under a last `click` as part of it, and Relay's commands are comments. */
function endOf({ type, range: { start, end } }: { type: string; range: Range }, source: string) {
  return type === 'Click' ? start + source.slice(start, end).split(/\r?\n/, 1)[0].length : end
}

/**
 * Reads a state diagram.
 *
 * @param options.story - Whether the source has steps, which lowers the limits.
 * @throws An error with a diagnostic at the first statement Mermaid refuses or Relay doesn't draw.
 */
export function readState(source: string, { story }: { story: boolean }): StateGraph {
  const { document, model, locate } = parseState(source)
  const [header, ...statements] = document.children
  const graph: StateGraph = {
    ...readPreamble(source, locate),
    type: 'state',
    direction: model.direction,
    ...(!statements.some((s) => s.type === 'Direction') && { anyDirection: true }),
    headerRange: locate(header.range),
    statements: document.children.map((statement) => ({
      range: locate(statement.range), end: endOf(statement, source),
    })),
    nodes: [], edges: [], groups: [], mentions: [], styles: noStyles(),
  }
  const reading: Reading = {
    source, graph, locate, model, limits: story ? playing : still,
    ...stateScopes(model),
    names: new Map(), dots: new Map(), lost: [], parts: 0, marks: 0,
  }
  for (const statement of statements) readStatement(reading, statement, 0)
  checkGeneratedIds(graph, reading.dots)
  checkRegions(graph)
  resolveMembership(graph)
  if (!reading.parts)
    fail('E_SYNTAX', graph.headerRange, 'The diagram has no states.', 'Add a state or a transition.')
  giveNames(reading)
  readSimpleStyles(graph, statements, source, locate)
  addWarnings(reading)
  return graph
}
