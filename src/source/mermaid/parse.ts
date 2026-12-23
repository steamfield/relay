/** The only place that calls a Mermaid parser. Turns its positions and errors into Relay's. */
import { sourceView } from '@mermaid-js/core/parser-kit'
import { preprocess } from '@mermaid-js/core/preprocess'
import { parseClass as parseClasses } from '@mermaid-js/diagram-class/language'
import { parseEr as parseTables } from '@mermaid-js/diagram-er/language'
import { parseFlowchart, type FlowDocument, type FlowModel } from '@mermaid-js/diagram-flowchart/language'
import {
  parseSequence as parseMessages,
  SequenceTokenKind,
  sequenceTokens,
  type SequenceDocument,
  type SequenceParseResult,
} from '@mermaid-js/diagram-sequence/language'
import { parseState as parseStates } from '@mermaid-js/diagram-state/language'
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

const limits = new Set(['EDGE_LIMIT', 'NODE_LIMIT', 'DEPTH_LIMIT', 'SOURCE_LIMIT'])

/** Repairs for problems where Mermaid doesn't say what it expected, or where Relay takes less. */
const repairs = new Map([
  ['UNEXPECTED_END', 'Remove end, or add a subgraph above it.'],
  ['UNCLOSED_SUBGRAPH', 'Add end after its members.'],
  ['UNCLOSED_STRING', 'Add a closing quote.'],
  ['UNCLOSED_FRONT_MATTER', 'Add a line with --- after it.'],
  ['UNKNOWN_DIRECTION', 'Use flowchart LR or another supported direction.'],
])
/** Mermaid's words for what it expected, where a person needs simpler ones. */
const wording = new Map([
  ['a line break or `;`', 'a line break'],
  ['`graph` or `flowchart`', 'a first line such as flowchart LR'],
])
/** What Mermaid would take, but no help to someone fixing a Relay diagram. */
const unhelpful = /^(?:the end of the text|a statement such as .*)$/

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

const sequenceRepairs = new Map([
  ['UNEXPECTED_END', 'Remove end, or open a block above it.'],
  ['UNCLOSED_BLOCK', 'Add end below what belongs in it.'],
  ['SEQUENCE_PARTICIPANT_DATA', 'Use settings such as @{ "type": "queue" }.'],
  ['SEQUENCE_INACTIVE', 'Remove it, or activate the participant above it.'],
  ['SEQUENCE_CREATE_MESSAGE', 'Put it right above the first message to the participant.'],
  ['SEQUENCE_DESTROY_MESSAGE', 'Put it right above the last message of the participant.'],
])

function sequenceRepair(problem: Problem) {
  const known = sequenceRepairs.get(problem.code)
  if (known) return known
  if (problem.code === 'UNEXPECTED' && problem.expected?.length)
    return 'Add ' + problem.expected.join(' or ').replaceAll('`', '') + '.'
  return 'Correct or remove this sequence statement.'
}

function checkSyntax(
  source: string,
  code: string,
  locate: Locate,
  diagnostics: readonly Problem[],
  repair: typeof repairFor,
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
  checkSyntax(source, code, locate, diagnostics, repairFor)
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

function stateRepair({ code }: Problem, found: string) {
  if (code === 'UNCLOSED_COMPOSITE') return 'Add } after the last state in this group.'
  if (code === 'COMPOSITE_DESCRIPTION') return 'Keep one description for the composite state.'
  if (found.startsWith('"')) return 'Give the state a name with state "Waiting" as W and use W in links.'
  if (found === '-') return 'Write a transition as a --> b.'
  return 'Correct or remove this state diagram statement.'
}

/**
 * Parses a state diagram with Mermaid 13.
 * @throws An error with a diagnostic at the first problem Mermaid reports.
 */
export function parseState(source: string) {
  const locate = locator(source)
  const { ast, model, diagnostics } = parseStates(source)
  checkSyntax(source, codeOf(source), locate, diagnostics, stateRepair)
  return { document: ast, model, locate }
}

function erRepair(problem: Problem, found: string) {
  const { code, message, expected = [] } = problem
  if (code === 'UNCLOSED_BLOCK') return 'Add } after the last field.'
  if (expected.includes('`]`')) return 'Put the name in quotes, as in a["Customer order"].'
  if (message.includes('`subgraph <id> [title]`'))
    return 'Put the title of a group in brackets, as in subgraph g["Goods"].'
  if (found.startsWith('"') && expected.some((text) => text.startsWith('a label')))
    return 'Add a closing quote.'
  if (message.includes('write a relationship as') || /^[-=.]/.test(found))
    return 'Write a relationship as a ||--o{ b : has.'
  if (expected.includes('an attribute type or name'))
    return 'Write a field as int id, with no spaces in the type, as in decimal(10,2) price.'
  if (expected.includes('an entity name')) return 'Correct this line, or start it with the name of a table.'
  return repairFor(problem, found)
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

function classRepair({ code, expected }: Problem) {
  if (code === 'UNCLOSED_BODY' || code === 'UNCLOSED_NAMESPACE') return 'Add } to close the block.'
  if (code === 'UNKNOWN_CLASS') return 'Declare the class before giving it an annotation.'
  if (expected?.includes('a namespace')) return 'Put it after the namespace.'
  if (code === 'UNCLOSED_STRING') return 'Add a closing quote.'
  if (code === 'UNEXPECTED') {
    if (expected?.includes('a quoted string')) return 'Put the words in quotes.'
    if (expected?.includes('a class name')) return 'Put the name of a class here.'
    if (expected?.some((text) => text.startsWith('a relationship')))
      return 'Write a relationship as A --> B or A <|-- B.'
    if (expected?.some((text) => text.startsWith('a style'))) return 'Add a style such as fill:#f9f.'
  }
  return 'Correct or remove this class diagram statement.'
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
