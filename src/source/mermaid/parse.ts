/** The only place that calls a Mermaid parser. Turns its positions and errors into Relay's. */
import { parseFlowchart, type FlowDocument, type FlowModel } from '@mermaid-js/diagram-flowchart/language'
import type { Span } from '../../contract.js'
import { fail } from '../syntax.mjs'

type Problem = ReturnType<typeof parseFlowchart>['diagnostics'][number]

/** A range as Mermaid counts it: UTF-16 offsets into the whole source, front matter included. */
export interface Range {
  start: number
  end: number
}
/** Adds the line and column to a range. A range over several lines ends with its first. */
export type Locate = (range: Range) => Span
/** A flowchart Mermaid accepted. */
export interface Tree {
  document: FlowDocument
  model: FlowModel
  locate: Locate
}

const limits = new Set(['EDGE_LIMIT', 'NODE_LIMIT', 'DEPTH_LIMIT', 'SOURCE_LIMIT'])

/** Repairs for problems where Mermaid doesn't say what it expected, or where Relay takes less. */
const repairs = new Map([
  ['UNEXPECTED_END', 'Remove end, or add a subgraph above it.'],
  ['UNCLOSED_SUBGRAPH', 'Add end after its members.'],
  ['UNCLOSED_STRING', 'Add a closing quote.'],
  ['UNKNOWN_DIRECTION', 'Use flowchart LR or another supported direction.'],
])
/** Mermaid's words for what it expected, where Relay takes less or a person needs more. */
const wording = new Map([
  ['a line break or `;`', 'a line break'],
  ['`graph` or `flowchart`', 'a first line such as flowchart LR'],
])
/** What Mermaid would take, but no help to someone fixing a Relay diagram. */
const unhelpful = /^(?:the end of the text|a statement such as .*)$/

/** Returns the same source with every comment line blanked, so offsets still match. */
export function withoutComments(source: string) {
  return source.replace(/^[ \t]*%%[^\n]*/gm, (comment) => ' '.repeat(comment.length))
}

/** Counts the lines that start at or before an offset. A long graph asks for thousands, so it halves the list. */
function linesUpTo(lineStarts: number[], offset: number) {
  let low = 0
  let high = lineStarts.length
  while (low < high) {
    const middle = (low + high) >> 1
    if (lineStarts[middle] <= offset) low = middle + 1
    else high = middle
  }
  return low
}

/** Returns a function that finds the line and column of any range in this source. */
export function locator(source: string): Locate {
  const lineStarts = [0]
  for (const { index } of source.matchAll(/\n/g)) lineStarts.push(index + 1)
  return ({ start, end }) => {
    const line = linesUpTo(lineStarts, start)
    const column = start - lineStarts[line - 1] + 1
    const { length } = source.slice(start, end).split(/\r?\n/, 1)[0]
    return { start, end: start + length, line, column, endColumn: column + length }
  }
}

/**
 * Rewrites two harmless things Mermaid 13 trips over, without moving any other character: a line with
 * nothing after its `%%`, which it reads as a part called `%%`, and blanks after a group's title, which
 * it refuses. Those blanks go to the start of the next line.
 */
function forgiving(source: string) {
  return source
    .replace(/^([ \t]*)%%$/gm, '$1  ')
    .replace(/^([ \t]*subgraph[ \t][^\n]*?\])([^\S\r\n]+)(\r?\n)/gm, '$1$3$2')
}

/** Leaves out the blanks around an error. One with nothing else moves to the last character before it. */
function visible(source: string, { start, end }: Range): Range {
  const text = source.slice(start, end)
  if (text.trim()) return { start: end - text.trimStart().length, end: start + text.trimEnd().length }
  const last = withoutComments(source).slice(0, start).trimEnd().length
  return { start: Math.max(0, last - 1), end: last }
}

/** Writes what to do about a problem, given the text it's at. */
function repairFor({ code, expected = [] }: Problem, found: string) {
  const known = repairs.get(code)
  if (known) return known
  const choices = expected
    .filter((choice) => !unhelpful.test(choice))
    .map((choice) => (wording.get(choice) ?? choice).replaceAll('`', ''))
  const closing = choices.find((choice) => choice !== 'label text')
  if (code === 'UNCLOSED' && closing) return 'Add ' + closing + ' to close it.'
  if (choices.includes('label text')) {
    if (found.startsWith('"')) return 'Put the quotes around the whole label, or take them out.'
    if (/^[()[\]{}]/.test(found)) return 'Put the label in double quotes, as in a["Pay (card)"].'
  }
  if (choices[0] === 'a line break' && /^[-=.<~]/.test(found)) return 'Use a --> b, a -.-> b or a ==> b.'
  return choices.length ? 'Add ' + choices.join(' or ') + '.' : 'Correct or remove this text.'
}

/**
 * Parses a flowchart with Mermaid 13.
 *
 * @throws An error with a `diagnostic` at the first problem Mermaid reports.
 */
export function parseGraph(source: string): Tree {
  const locate = locator(source)
  const { ast, model, diagnostics } = parseFlowchart(forgiving(source))
  const problem = diagnostics.find(({ severity }) => severity === 'error')
  if (problem) {
    const range = visible(source, problem.range)
    if (limits.has(problem.code))
      fail('E_LIMIT', locate(range), 'Too many nodes, links or nested groups.', 'Split the explanation.')
    const message = problem.message.replace(/\s*\n\s*/g, ' ')
    fail('E_SYNTAX', locate(range), message, repairFor(problem, source.slice(range.start, range.end)))
  }
  return { document: ast, model, locate }
}
