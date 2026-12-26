/** Reads one mention of a part: its ID, its outline and its label. */
import type { FlowNodeStmt } from '@mermaid-js/diagram-flowchart/language'
import type { Part, Span } from '../../contract.js'
import { longLabel } from '../../payload/limits.js'
import { isKeyword, graphId } from '../names.mjs'
import { fail } from '../syntax.mjs'
import { readLines, readName } from './labels.js'
import type { Locate, Range } from './parse.js'
import { readShapeData, type Pictures } from './shapes.js'

/** A part or a group as the graph names it. */
export interface Named {
  id: string
  label: string
  idRange: Span
  labelRange?: Span
  range: Span
}

/** Mermaid's names for the shapes Relay draws, with the brackets that close each. */
const outlines = new Map<string, { shape: Part['shape']; close: string }>([
  ['square', { shape: 'square', close: ']' }],
  ['round', { shape: 'round', close: ')' }],
  ['diamond', { shape: 'diamond', close: '}' }],
  ['cylinder', { shape: 'cylinder', close: ')]' }],
  ['stadium', { shape: 'pill', close: '])' }],
  ['ellipse', { shape: 'pill', close: '-)' }],
  ['circle', { shape: 'circle', close: '))' }],
  ['doublecircle', { shape: 'ring', close: ')))' }],
  ['hexagon', { shape: 'hexagon', close: '}}' }],
  ['subroutine', { shape: 'framed', close: ']]' }],
  ['lean_right', { shape: 'slanted', close: '/]' }],
  ['lean_left', { shape: 'slanted', close: '\\]' }],
  ['trapezoid', { shape: 'slanted', close: '\\]' }],
  ['inv_trapezoid', { shape: 'slanted', close: '/]' }],
  ['odd', { shape: 'slanted', close: ']' }],
])

/**
 * Checks the ID of a part or a group, and returns it.
 *
 * @throws An error with a `diagnostic` when the ID is a keyword.
 */
export function readId(name: string, range: Range, kind: 'node' | 'group', source: string, locate: Locate) {
  return graphId(name, locate(range), kind, source)
}

/**
 * Explains an ID that Mermaid read as a keyword, such as a part called `style`. Returns when nothing on
 * the line is one.
 *
 * @param at - Where on the line Mermaid's statement or its error starts.
 * @param token - Whether the text at `at` is what Mermaid refused, so a keyword there was meant as an ID.
 * @throws An error with a `diagnostic` that suggests an unused ID.
 */
export function refuseKeyword(source: string, at: number, token: boolean, locate: Locate) {
  const lineStart = source.lastIndexOf('\n', at - 1) + 1
  const [line] = source.slice(lineStart).split('\n', 1)
  const kind = /^[ \t]*subgraph[ \t]/.test(line) ? 'group' : 'node'
  const refuse = (start: number, word = '') => {
    if (isKeyword(word, kind)) graphId(word, locate({ start, end: start + word.length }), kind, source)
  }
  // Mermaid puts the error for some keywords after the word.
  const before = source.slice(lineStart, at)
  const start = /\w/.test(source[at] ?? '') ? lineStart + before.search(/\w*$/) : at
  if (token && source.slice(lineStart, start).trim()) refuse(start, /^\w+/.exec(source.slice(start))?.[0])
  // A keyword that opens a line is an ID when a label or an arrow follows it, or nothing does.
  const first = /^([ \t]*)(\w+)(?=[ \t]*(?:[[({]|-->|-\.->|==>|\r?$))/.exec(line)
  if (first) refuse(lineStart + first[1].length, first[2])
}

/** Returns the outline Relay draws, and refuses whatever else is written after the ID. */
function readOutline(node: FlowNodeStmt, source: string, locate: Locate): Part['shape'] {
  const outline = node.shape === undefined ? undefined : outlines.get(node.shape)
  const drawn = outline && node.label ? node.label.range.end + outline.close.length : node.nameRange.end
  // An outline Relay can't draw is left over, and so is `@{…}` after one it can.
  const written = source.slice(drawn, node.range.end).trimStart()
  const extra = node.className === undefined ? written : written.replace(/^:::\S+$/, '')
  if (extra)
    fail(
      'E_UNSUPPORTED',
      locate({ start: node.range.end - extra.length, end: node.range.end }),
      'Relay can’t draw this shape or style yet.',
      'Use a[Text], a(Text), a{Text}, a[(Text)] or a@{ shape: docs, label: "Text" }.',
    )
  return outline?.shape ?? 'square'
}

/** Reads the outline and the label, from the brackets or from `@{…}`. */
function readFace(node: FlowNodeStmt, source: string, locate: Locate, pictures: Pictures) {
  if (node.dataRange && !node.shape && node.dataRange.end === node.range.end) {
    const { shape, label } = readShapeData(source, node.dataRange, locate, pictures)
    return { shape, name: label && readLines(label, longLabel, locate) }
  }
  const shape = readOutline(node, source, locate)
  return { shape: node.label && shape, name: node.label && readName(node.label, longLabel, source, locate) }
}

/**
 * Reads a part's ID, outline and label. Without a label, the ID is the label.
 *
 * @returns `declared` is true when this mention says how the part looks or what it's called.
 * @throws An error with a `diagnostic` at the first token Relay can't draw.
 */
export function readPart(
  node: FlowNodeStmt,
  source: string,
  locate: Locate,
  pictures: Pictures,
): Named & Pick<Part, 'shape'> & { declared: boolean } {
  const id = readId(node.name, node.nameRange, 'node', source, locate)
  const { shape, name } = readFace(node, source, locate, pictures)
  const part = { id, shape: shape ?? 'square', idRange: locate(node.nameRange), range: locate(node.range) }
  if (!name) return { ...part, label: id, declared: !!shape }
  const { text, range } = name
  if (!text) fail('E_UNSUPPORTED', range, 'Relay can’t draw a part without a name.', 'Write a label.')
  return { ...part, label: text, labelRange: range, declared: true }
}
