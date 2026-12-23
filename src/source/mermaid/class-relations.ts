/** Reads the marks and words of a class relationship in the order the author wrote its ends. */
import type { ClassRelation, ClassRelationStmt, ClassTextNode } from '@mermaid-js/diagram-class/language'
import { oneLine } from '../../contract.js'
import { linkId } from '../../links.js'
import { classLimits } from '../../payload/limits.js'
import { endWords, relationWords } from '../../table-words.js'
import { fail } from '../syntax.mjs'
import type { ClassGraph } from './class.js'
import type { Locate } from './parse.js'
import { afterColon, checkCount, readText } from './reading.js'

const marks = {
  none: 'none', extension: 'triangle', composition: 'diamond', aggregation: 'hollow-diamond',
  dependency: 'open', lollipop: 'none',
} as const

const counts = new Map([
  ['1', endWords.one], ['0..1', endWords.maybe], ['*', endWords.any],
  ['0..*', endWords.any], ['1..*', endWords.some],
])

function count(label: ClassTextNode | undefined, locate: Locate) {
  if (!label) return
  const { start, end } = label.range
  const words = oneLine(readText(label.text, { start: start + 1, end: end - 1 }, locate, 40).text)
  return counts.get(words) ?? words
}

/**
 * Adds one link, with Relay's own words only if it reads in one direction and has no text of its own.
 * @throws A positioned diagnostic for excess links or invalid labels.
 */
export function addRelation(
  graph: ClassGraph, node: ClassRelationStmt, relation: ClassRelation, source: string, locate: Locate,
) {
  const { edges } = graph
  const range = locate(node.range)
  checkCount(edges.length + 1, classLimits.links, 'links', range)
  const { start, end, line: style } = relation
  const from = start.type === 'lollipop' ? addInterface(graph, node.children[0], locate) : start.id
  const to = end.type === 'lollipop' ? addInterface(graph, node.children[1], locate) : end.id
  const ordinal = edges.filter((edge) => edge.from === from && edge.to === to).length + 1
  const ends = { from: marks[start.type], to: marks[end.type] }
  const left = count(node.startLabel, locate)
  const right = count(node.endLabel, locate)
  const title = node.label && readText(
    node.label.text, afterColon(source, node.label.range.start, node.range.end), locate,
  )
  const both = ends.from !== 'none' && ends.to !== 'none'
  const mark = ends.from === 'none' ? ends.to : ends.from
  const label = title?.text || (both ? '' : relationWords[mark][style])
  edges.push({
    id: linkId(from, to, ordinal), number: edges.length, from, to, range, style, ends, label, weight: 'normal',
    ...(title?.text && { labelRange: title.range }),
    ...(!title?.text && !both && { relation: true }),
    ...((left || right) && { endWords: { ...(left && { from: left }), ...(right && { to: right }) } }),
  })
}

/** Each lollipop gets a fresh ID, even when another interface or class has the same name. */
function addInterface(graph: ClassGraph, ref: ClassRelationStmt['children'][number], locate: Locate) {
  const id = 'interface ' + (graph.nodes.filter((node) => node.shape === 'round').length + 1)
  const clash = graph.nodes.find((node) => node.id === id)
  if (clash)
    fail('E_UNSUPPORTED', clash.idRange, 'This ID names an interface in this diagram.', 'Give the class another ID.')
  const idRange = locate(ref.range)
  const label = readText(ref.name, ref.range, locate).text
  if (!label) fail('E_UNSUPPORTED', idRange, 'An interface needs a name.', 'Write its name beside ().')
  graph.nodes.push({ id, idRange, range: idRange, label, shape: 'round', declared: true, group: null })
  return id
}
