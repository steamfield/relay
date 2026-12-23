/** Reads one mention of a part: its ID, its outline and its label. */
import type { FlowNodeStmt } from '@mermaid-js/diagram-flowchart/language'
import type { Part, Span } from '../../contract.js'
import { isKeyword, graphId } from '../names.mjs'
import { fail, id, plain } from '../syntax.mjs'
import type { Locate, Range } from './parse.js'

/** A part or a group as the graph names it. */
export interface Named {
  id: string
  label: string
  idRange: Span
  labelRange?: Span
  range: Span
}

const titleLimit = 80
const wholeId = new RegExp('^' + id + '$')
/** Mermaid's names for the shapes Relay draws, with the brackets each is written in. */
const outlines = new Map<string, { shape: Part['shape']; open: string; close: string }>([
  ['square', { shape: 'square', open: '[', close: ']' }],
  ['round', { shape: 'round', open: '(', close: ')' }],
  ['diamond', { shape: 'diamond', open: '{', close: '}' }],
  ['cylinder', { shape: 'cylinder', open: '[(', close: ')]' }],
])

/**
 * Reads the ID of a part or a group.
 *
 * @throws An error with a `diagnostic` when the ID is a keyword or uses characters Relay doesn't take yet.
 */
export function readId(source: string, range: Range, kind: 'node' | 'group', locate: Locate): string {
  const name = source.slice(range.start, range.end)
  if (!wholeId.test(name))
    fail(
      'E_UNSUPPORTED',
      locate(range),
      'Relay can’t use this ID yet.',
      'Use letters, digits or underscores, starting with a letter. Keep any other text as the label.',
    )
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

/** Finds the brackets and label, and refuses whatever else is written after the ID. */
function readOutline(node: FlowNodeStmt, source: string, locate: Locate) {
  const start = node.nameRange.end
  const written = source.slice(start, node.range.end)
  const outline = node.shape === undefined ? undefined : outlines.get(node.shape)
  const label = node.label && source.slice(node.label.range.start, node.label.range.end)
  const drawn = outline && label !== undefined ? outline.open + label + outline.close : ''
  // An outline Relay can't draw doesn't match, so all of it is left over. A class or `@{…}` follows one.
  const rest = written.startsWith(drawn) ? written.slice(drawn.length) : written
  const extra = rest.trimStart()
  if (extra || /^\[\s*[&/\\]/.test(written))
    fail(
      'E_UNSUPPORTED',
      locate({ start: node.range.end - (extra || written).length, end: node.range.end }),
      'Relay can’t draw this shape or style yet.',
      'Use a[Text], a(Text), a{Text} or a[(Text)].',
    )
  return outline && label !== undefined ? { ...outline, label, start: start + outline.open.length } : undefined
}

/**
 * Reads a part's ID, outline and label. Without a label, the ID is the label.
 *
 * @throws An error with a `diagnostic` at the first token Relay can't draw.
 */
export function readPart(node: FlowNodeStmt, source: string, locate: Locate): Named & Pick<Part, 'shape'> {
  const name = readId(source, node.nameRange, 'node', locate)
  const idRange = locate(node.nameRange)
  const range = locate(node.range)
  const outline = readOutline(node, source, locate)
  if (!outline) return { id: name, label: name, shape: 'square', idRange, range }

  // Mermaid rewrites entities in its own copy of the text, so the label comes from the source.
  const quoted = /^"([^"`]*)"$/.exec(outline.label)
  const text = quoted ? quoted[1] : outline.label
  const start = outline.start + (quoted ? 1 : 0)
  const labelRange = locate({ start, end: start + text.length })
  if (quoted ? outline.shape !== 'square' : /[[\]{}()|"`]/.test(text))
    fail(
      'E_UNSUPPORTED',
      labelRange,
      'Relay can’t draw this label yet.',
      'Use plain text, or a quoted rectangular label for brackets.',
    )
  const label = plain(text, labelRange, titleLimit)
  return { id: name, label, shape: outline.shape, idRange, labelRange, range }
}
