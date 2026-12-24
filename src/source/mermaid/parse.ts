/** The only place that calls a Mermaid parser. Turns its positions and errors into Relay's. */
import { sourceView } from '@mermaid-js/core/parser-kit'
import { preprocess } from '@mermaid-js/core/preprocess'
import { parseClass as parseClasses } from '@mermaid-js/diagram-class/language'
import { parseEr as parseTables } from '@mermaid-js/diagram-er/language'
import { parseFlowchart, type FlowDocument, type FlowModel } from '@mermaid-js/diagram-flowchart/language'
import { parseGantt as parsePlan, type GanttDocument, type GanttParseResult } from '@mermaid-js/diagram-gantt/language'
import {
  parseSequence as parseMessages,
  SequenceTokenKind,
  sequenceTokens,
  type SequenceDocument,
  type SequenceParseResult,
} from '@mermaid-js/diagram-sequence/language'
import { parsePie as parseSlices, type PieDocument } from '@mermaid-js/diagram-pie/language'
import { parseState as parseStates } from '@mermaid-js/diagram-state/language'
import type { Span } from '../../contract.js'
import { fail } from '../syntax.mjs'
import {
  classRepair, erRepair, ganttRepair, graphRepair, pieRepair, sequenceRepair, stateRepair, type Problem,
} from './repairs.js'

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
  /** The source with front matter, directives and comments blanked. */
  code: string
  locate: Locate
}

/** A sequence diagram Mermaid accepted. */
export interface SequenceTree {
  document: SequenceDocument
  model: SequenceParseResult['model']
  /** The source with front matter, directives and comments blanked. */
  code: string
  /** The rest of the line after a block, branch, box or rect, by where its keyword starts. */
  headings: ReadonlyMap<number, Range>
  locate: Locate
}

/** What a Gantt chart says, with every date still as text. */
export type GanttModel = GanttParseResult['model']
/** A Gantt chart Mermaid accepted. */
export interface GanttTree {
  document: GanttDocument
  model: GanttModel
  locate: Locate
}

/** A pie chart Mermaid accepted. */
export interface PieTree {
  document: PieDocument
  model: ReturnType<typeof parseSlices>['model']
  /** The source with front matter, directives and comments blanked. */
  code: string
  /** The first line's `pie` or `pie showData`. */
  header: Range
  locate: Locate
}

const limits = new Set(['EDGE_LIMIT', 'NODE_LIMIT', 'DEPTH_LIMIT', 'SOURCE_LIMIT'])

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

/** Blanks each line with nothing after its `%%`, which Mermaid 13 reads as a part called `%%`. */
const withoutBareComments = (source: string) => source.replace(/^([ \t]*)%%(?=[ \t]*\r?$)/gm, '$1  ')

/**
 * Rewrites two harmless things Mermaid 13 trips over, without moving any other character: a comment without
 * words, and blanks after a group's title, which it refuses. Those blanks go to the start of the next line.
 */
function forgiving(source: string) {
  return withoutBareComments(source)
    .replace(/^([ \t]*subgraph[ \t][^\n]*?\])([^\S\r\n]+)(\r?\n)/gm, '$1$3$2')
}

/** Returns the source with everything but the diagram blanked, so offsets still match. */
export function codeOf(source: string) {
  const text = forgiving(source)
  const { bodyStart, directives } = preprocess(text)
  const { holes } = sourceView(
    text,
    bodyStart,
    directives.map(({ range }) => range),
  )
  let code = ''
  for (const { start, end } of [{ start: 0, end: bodyStart }, ...holes]) {
    code += text.slice(code.length, start)
    code += text.slice(code.length, end).replace(/[^\r\n]/g, ' ')
  }
  return code + text.slice(code.length)
}

/** Leaves out the blanks around an error. One with nothing else moves to the last character before it. */
function visible(source: string, code: string, { start, end }: Range): Range {
  const text = source.slice(start, end)
  if (text.trim()) return { start: end - text.trimStart().length, end: start + text.trimEnd().length }
  const last = code.slice(0, start).trimEnd().length
  return { start: Math.max(0, last - 1), end: last }
}

function checkSyntax(
  source: string,
  code: string,
  locate: Locate,
  diagnostics: readonly Problem[],
  repair: (problem: Problem, found: string) => string,
) {
  const problem = diagnostics.find(({ severity }) => severity === 'error')
  if (!problem) return
  // Mermaid puts this one at the end of the text, and the opening line in what it's related to.
  const opening = problem.code === 'UNCLOSED_FRONT_MATTER' ? problem.related?.[0].range : undefined
  // What comes next can be a comment or a setting, which says nothing about the line that isn't finished.
  const text = problem.expected ? code : source
  const range = visible(text, code, opening ?? problem.range)
  if (limits.has(problem.code))
    fail('E_LIMIT', locate(range), 'Too many nodes, links or nested groups.', 'Split the explanation.')
  const message = problem.message.replace(/\s*\n\s*/g, ' ')
  fail('E_SYNTAX', locate(range), message, repair(problem, source.slice(range.start, range.end)))
}

/**
 * Parses a flowchart with Mermaid 13.
 *
 * @throws An error with a `diagnostic` at the first problem Mermaid reports.
 */
export function parseGraph(source: string): Tree {
  const locate = locator(source)
  const code = codeOf(source)
  const { ast, model, diagnostics } = parseFlowchart(forgiving(source))
  checkSyntax(source, code, locate, diagnostics, graphRepair)
  return { document: ast, model, code, locate }
}

/** Mermaid's tree has the text of a heading without its place, so this takes the places from the tokens. */
function headingsIn(source: string) {
  const headings = new Map<number, Range>()
  let keyword = 0
  for (const { kind, range } of sequenceTokens(source)) {
    if (kind === SequenceTokenKind.RestOfLine) headings.set(keyword, range)
    keyword = range.start
  }
  return headings
}

/**
 * Parses a sequence diagram with Mermaid 13.
 *
 * @throws An error with a `diagnostic` at the first problem Mermaid reports.
 */
export function parseSequence(source: string): SequenceTree {
  const locate = locator(source)
  const code = codeOf(source)
  const { ast, model, diagnostics } = parseMessages(source)
  checkSyntax(source, code, locate, diagnostics, sequenceRepair)
  return { document: ast, model, code, headings: headingsIn(source), locate }
}

/**
 * Parses a state diagram with Mermaid 13.
 * @throws An error with a diagnostic at the first problem Mermaid reports.
 */
export function parseState(source: string) {
  const locate = locator(source)
  const { ast, model, diagnostics } = parseStates(withoutBareComments(source))
  checkSyntax(source, codeOf(source), locate, diagnostics, stateRepair)
  return { document: ast, model, locate }
}

/**
 * Parses an ER diagram with Mermaid 13.
 * @throws An error with a diagnostic at the first problem Mermaid reports.
 */
export function parseEr(source: string) {
  const locate = locator(source)
  const { ast, model, symbols, diagnostics } = parseTables(withoutBareComments(source))
  checkSyntax(source, codeOf(source), locate, diagnostics, erRepair)
  return { document: ast, model, symbols, locate }
}

/**
 * Parses a class diagram with Mermaid 13.
 * @throws An error with a diagnostic at the first problem Mermaid reports.
 */
export function parseClass(source: string) {
  const locate = locator(source)
  const { ast, model, symbols, diagnostics } = parseClasses(withoutBareComments(source))
  checkSyntax(source, codeOf(source), locate, diagnostics, classRepair)
  return { document: ast, model, symbols, locate }
}

/**
 * Parses a Gantt chart with Mermaid 13, without its scheduler.
 * @throws An error with a diagnostic at the first problem Mermaid reports.
 */
export function parseGantt(source: string): GanttTree {
  const locate = locator(source)
  const { ast, model, diagnostics } = parsePlan(source)
  checkSyntax(source, source, locate, diagnostics, ganttRepair)
  return { document: ast, model, locate }
}

/**
 * Parses a pie chart with Mermaid 13.
 * @throws An error with a diagnostic at the first problem Mermaid reports.
 */
export function parsePie(source: string): PieTree {
  const locate = locator(source)
  const code = codeOf(source)
  const { ast, model, diagnostics } = parseSlices(source)
  const header = ast.children.find(({ type }) => type === 'Header')?.range
  const problem = diagnostics.find(({ severity }) => severity === 'error')
  if (problem?.code === 'PIE_NEGATIVE_VALUE')
    fail('E_SYNTAX', locate(problem.range), 'A slice can’t be less than 0.', 'Write a value of 0 or more.')
  // Mermaid finds a line that stops short at the end of the text, where there is nothing to point at.
  const placed = problem && header && problem.range.start === problem.range.end &&
    problem.code !== 'UNCLOSED_FRONT_MATTER' ? [{ ...problem, range: header }] : diagnostics
  checkSyntax(source, code, locate, placed, pieRepair)
  return { document: ast, model, code, header: header!, locate }
}
