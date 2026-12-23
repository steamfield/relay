/** Reads classes, namespaces, relationships and notes from Mermaid's class diagram model and source tree. */
import { classTokens, ClassTokenKind } from '@mermaid-js/diagram-class/language'
import type {
  ClassMemberNode, ClassNoteStmt, ClassStatementNode, ClassTextNode,
} from '@mermaid-js/diagram-class/language'
import { oneLine, type Part, type Span } from '../../contract.js'
import { classLimits } from '../../payload/limits.js'
import { fail } from '../syntax.mjs'
import { addAccessible } from './accessible.js'
import { classSections } from './class-members.js'
import { addRelation } from './class-relations.js'
import { address } from './clicks.js'
import type { Graph } from './flowchart.js'
import { parseClass, type Range } from './parse.js'
import { checkCount, mention, readText, resolveMembership, tableGraph, tableWarnings } from './reading.js'
import { missedClasses, readSimpleStyles, tableStyles } from './simple-styles.js'

/** A class diagram before Relay commands. Only classes have sections and only notes can be attached. */
export interface ClassGraph extends Graph {
  type: 'class'
  nodes: (Graph['nodes'][number] & Pick<Part, 'sections' | 'attached'> & { subtitle?: string })[]
  anyDirection?: true
}

interface Reading extends ReturnType<typeof parseClass> {
  source: string
  graph: ClassGraph
  classes: Map<string, Span>
  namespaces: Map<string, Span>
  members: Map<string, ClassMemberNode>
  labels: Map<string, Range>
  annotations: Map<string, Range[]>
}

function* statementsIn(nodes: ClassStatementNode[]): Generator<ClassStatementNode> {
  for (const node of nodes) {
    yield node
    if (node.type === 'Namespace') yield* statementsIn(node.children)
  }
}

/** Mermaid calls a lollipop a class reference when the other end also has a mark. */
function declarations(nodes: ClassStatementNode[], { model }: Reading) {
  const classes = new Set<number>()
  const interfaces = new Set<number>()
  let index = 0
  for (const node of nodes) {
    if (node.type === 'Class') classes.add(node.nameRange.start)
    if (node.type === 'MemberStatement') classes.add(node.children[0].range.start)
    if (node.type !== 'Relation') continue
    const { start, end } = model.relations[index++]
    for (const [side, ref] of node.children.entries()) {
      const target = (side === 0 ? start : end).type === 'lollipop' ? interfaces : classes
      target.add(ref.range.start)
    }
  }
  return { classes, interfaces }
}

/**
 * A simple name's symbol leaves out its backticks, while a name with spaces keeps even the generic.
 * A rename replaces the name with its backticks and leaves the generic where it is.
 */
function nameRange(source: string, { start, end }: Range) {
  if (source[start - 1] === '`' && source[end] === '`') return { start: start - 1, end: end + 1 }
  const close = source[start] === '`' ? source.indexOf('`', start + 1) : -1
  return { start, end: close > start && close < end ? close + 1 : end }
}

function namesIn(reading: Reading, nodes: ClassStatementNode[]) {
  const { source, graph, symbols, locate, classes, namespaces } = reading
  const declared = declarations(nodes, reading)
  for (const { kind, name, range } of symbols) {
    if (kind !== 'class' && kind !== 'namespace') continue
    const at = locate(nameRange(source, range))
    if (kind === 'class' && !declared.interfaces.has(at.start)) {
      mention(graph, name, at)
      if (declared.classes.has(at.start) && !classes.has(name)) classes.set(name, at)
    }
    if (kind === 'namespace') {
      if (!namespaces.has(name)) namespaces.set(name, at)
      const written = source.slice(at.start, at.end)
      if (written === name || written === '`' + name + '`') mention(graph, name, at)
    }
  }
  for (const node of nodes)
    if (node.type === 'CssClass')
      for (const { id, ...range } of missedClasses(node, source)) mention(graph, id, locate(range))
}

function inside({ range: { start, end } }: ClassTextNode, source: string) {
  const first = source.indexOf('"', start)
  const last = source.lastIndexOf('"', end - 1)
  return first >= start && last > first ? { start: first + 1, end: last } : { start, end }
}

function recordText({ source, members, labels }: Reading, node: ClassStatementNode) {
  if (node.type === 'Class') {
    if (node.label) labels.set(node.classId, inside(node.label, source))
    for (const member of node.children) members.set(member.id, member)
  }
  if (node.type === 'MemberStatement') {
    const member = node.children[1]
    if (member) members.set(member.id, member)
  }
  if (node.type === 'Namespace' && node.label) labels.set(node.name, inside(node.label, source))
}

/** Mermaid keeps annotations in the model but leaves those inside a class body out of its tree. */
function annotationRanges(source: string, nodes: ClassStatementNode[]) {
  const ranges = new Map<string, Range[]>()
  const tokens = classTokens(source)
  let cursor = 0
  for (const node of nodes) {
    if (node.type !== 'Class' && node.type !== 'Annotation' && node.type !== 'MemberStatement') continue
    const id = node.type === 'Class' ? node.classId : node.children[0].classId
    while (tokens[cursor]?.range.start < node.range.start) cursor++
    let open = 0
    while (tokens[cursor]?.range.start < node.range.end) {
      const { kind, range } = tokens[cursor++]
      if (kind === ClassTokenKind.AnnotationStart) open = range.start
      let at: Range | undefined
      if (kind === ClassTokenKind.AnnotationEnd) at = { start: open, end: range.end }
      if (kind === ClassTokenKind.Member || kind === ClassTokenKind.Label) {
        const text = source.slice(range.start, range.end).trimEnd()
        const start = text.indexOf('<<')
        if (start >= 0 && text.endsWith('>>') && /^\s*:?\s*$/.test(text.slice(0, start)))
          at = { start: range.start + start, end: range.start + text.length }
      }
      if (!at) continue
      if (!ranges.has(id)) ranges.set(id, [])
      ranges.get(id)!.push(at)
    }
  }
  return ranges
}

function readClasses({ graph, model, classes, labels, members, locate, annotations: places }: Reading) {
  for (const node of model.classes) {
    const { id, parent, annotations, type } = node
    const idRange = classes.get(id)
    if (!idRange) continue
    checkCount(graph.nodes.length + 1, classLimits.classes, 'classes', idRange)
    const at = labels.get(id)
    const title = at && readText(node.label, at, locate)
    const name = title?.text || readText(id, idRange, locate).text
    if (!name) fail('E_UNSUPPORTED', idRange, 'A class needs a name.', 'Give it a name in brackets.')
    const label = type ? name + '<' + readText(type, idRange, locate).text + '>' : name
    checkCount([...label].length, 80, 'characters in a name', title?.range ?? idRange)
    let subtitle = ''
    for (const [index, annotation] of annotations.entries()) {
      const range = places.get(id)?.[index] ?? idRange
      const text = oneLine(readText(annotation, range, locate, 40).text)
      subtitle += (subtitle ? ', ' : '') + text
      checkCount([...subtitle].length, 40, 'characters in a subtitle', locate(range))
    }
    const sections = classSections(node, members, locate)
    graph.nodes.push({
      id, label, subtitle, idRange, range: idRange, shape: 'square', declared: true, group: parent ?? null,
      ...(title?.text && { labelRange: title.range }),
      ...(sections.length && { sections }),
    })
  }
}

function readNamespaces({ graph, model, namespaces, labels, locate, classes }: Reading) {
  for (const { id, label, explicit, parent } of model.namespaces) {
    const idRange = namespaces.get(id) ?? [...namespaces].find(([name]) => name.startsWith(id + '.'))![1]
    checkCount(graph.groups.length + 1, classLimits.groups, 'namespaces', idRange)
    if (classes.has(id))
      fail('E_UNSUPPORTED', idRange, 'A class and namespace have the same ID.', 'Rename the namespace.')
    const labelRange = locate(labels.get(id) ?? idRange)
    graph.groups.push({
      id, idRange, range: idRange, labelRange, parent, nodes: [],
      label: oneLine(readText(label, labelRange, locate).text),
      ...(!explicit && { generated: true }),
    })
  }
}

function classFor(graph: ClassGraph, id: string, at: Span) {
  const node = graph.nodes.find((node) => node.id === id && node.shape === 'square')
  if (!node) fail('E_REFERENCE', at, 'No class has this ID.', 'Declare the class or use another class’s ID.')
  return node
}

function addNote({ graph, source, model, locate }: Reading, node: ClassNoteStmt) {
  const target = node.children[0]
  const owner = target && classFor(graph, target.classId, locate(target.range))
  const label = readText(node.text.text, inside(node.text, source), locate, 200)
  if (!label.text) return
  const note = model.notes.find((note) => note.id === node.noteId)!
  const group = owner ? owner.group : note.parent ?? null
  const id = 'note ' + (graph.nodes.filter((part) => part.shape === 'note').length + 1)
  const idRange = locate({ start: node.range.start, end: node.range.start + 4 })
  graph.nodes.push({
    id, idRange, range: locate(node.range), label: label.text, labelRange: label.range, group,
    declared: true, shape: 'note', ...(owner && { attached: owner.id }),
  })
}

function readStatements(reading: Reading, nodes: ClassStatementNode[]) {
  const { graph, model, source, locate } = reading
  const classes = graph.nodes.length
  for (const node of nodes) {
    const { type, range } = node
    if (type === 'AccTitle' || type === 'AccDescr') addAccessible(graph, { type, range }, source, locate)
    if (type === 'Click') {
      for (const mention of graph.mentions) {
        if (mention.range.start < range.start || mention.range.end > range.end) continue
        const target = classFor(graph, mention.id, mention.range)
        if (node.url !== undefined) target.href = address(source, range, locate)
      }
    }
    if (type === 'Note') addNote(reading, node)
    if (type === 'Relation') addRelation(graph, node, model.relations[graph.edges.length], source, locate)
    checkCount(graph.nodes.length - classes, classLimits.marks, 'notes and interfaces', locate(range))
  }
}

/**
 * Reads a class diagram.
 * @throws A positioned diagnostic at the first statement Mermaid refuses or Relay can't draw.
 */
export function readClass(source: string): ClassGraph {
  const parsed = parseClass(source)
  const { document, model, symbols, locate } = parsed
  const graph: ClassGraph = {
    ...tableGraph(source, locate, document.children, model.direction), type: 'class',
  }
  const nodes = [...statementsIn(document.children)]
  const annotated = model.classes.some((node) => node.annotations.length)
  const reading: Reading = {
    annotations: annotated ? annotationRanges(source, nodes) : new Map(),
    ...parsed, graph, source, classes: new Map(), namespaces: new Map(), members: new Map(), labels: new Map(),
  }
  namesIn(reading, nodes)
  if (!reading.classes.size)
    fail('E_SYNTAX', graph.headerRange, 'The diagram has no classes.', 'Add a class or a relationship.')
  for (const node of nodes) recordText(reading, node)
  readNamespaces(reading)
  readClasses(reading)
  readStatements(reading, nodes)
  resolveMembership(graph)
  readSimpleStyles(graph, tableStyles(nodes, symbols, source, locate, 'cssClass'), source, locate)
  tableWarnings(graph, model.warnings, locate, 'classes', reading.classes.size)
  return graph
}
