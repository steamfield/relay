/** Builds the view of a picture from what the reader of its type found. A reader needs nothing else from here. */
import type { Picture, PictureData, PictureKind, Span } from '../../../contract.js'
import { pictureNames, pictureTypes } from '../../../picture/kinds.js'
import { inOrder, type Notice } from '../../notices.js'
import { addAccessible } from '../accessible.js'
import type { Graph } from '../flowchart.js'
import type { Locate, Range } from '../parse.js'
import type { Problem } from '../repairs.js'
import type { Settings } from '../settings.js'
import { noStyles } from '../styles.js'

/** A picture before Relay commands. Its one node is called `picture` and has the header's range. */
export interface PictureGraph extends Graph {
  type: 'picture'
  picture: Picture
}

/** What Relay knows about reading one type Mermaid draws. */
export interface PictureReader {
  /** The word the source starts with, and what can follow it. Mermaid wants these capitals. */
  header: RegExp
  /** The word an author should write. */
  name: string
  /** In a list of what an author can use, such as "a pie chart". */
  called: string
  /** Whether Relay draws it. A fence of another type is left to the host. */
  admitted: boolean
  /** @throws An error with a `diagnostic` at the exact token. */
  read(source: string): PictureGraph
}

/** What a reader found in one source. */
export interface PictureParts {
  source: string
  header: Range
  /** Every statement of Mermaid's document, in source order. */
  statements: readonly { type: string; range: Range }[]
  locate: Locate
  settings: Settings
  /** The title written among the statements, which wins over the one in the front matter. */
  title: string
  /** What Mermaid draws. */
  drawn: string
  data: PictureData
  /** What `pictureText` left out of the labels. */
  ignored: ReadonlySet<string>
  warnings: Notice[]
}

const blank = (text: string) => text.replace(/[^\r\n]/g, ' ')

/** Blanks everything outside these ranges, which are in source order, so each token keeps its place. */
export function only(code: string, ranges: Range[]): string {
  let kept = ''
  for (const { start, end } of ranges) kept += blank(code.slice(kept.length, start)) + code.slice(start, end)
  return kept + blank(code.slice(kept.length))
}

/**
 * Mermaid finds a line that stops short at the end of the text, where there is nothing to point at. This puts such an
 * error on the header, for `checkSyntax`.
 */
export function placed(diagnostics: readonly Problem[], header: Range | undefined): readonly Problem[] {
  const problem = diagnostics.find(({ severity }) => severity === 'error')
  const isNowhere = problem && problem.range.start === problem.range.end && problem.code !== 'UNCLOSED_FRONT_MATTER'
  return header && isNowhere ? [{ ...problem, range: header }] : diagnostics
}

/** The part Relay makes, so a picture can be opened and checked as every other view is. */
const onlyPart = (kind: PictureKind, header: Span): Graph['nodes'][number] => ({
  id: 'picture', label: pictureNames[kind], shape: 'square', group: null,
  idRange: header, range: header, declared: false,
})

/** @throws An error with a `diagnostic` at an `accTitle` or `accDescr` that is too long. */
export function pictureGraph(parts: PictureParts): PictureGraph {
  const { source, statements, locate, settings, data, ignored } = parts
  const { kind } = data
  const headerRange = locate(parts.header)
  const leftOut = [...ignored].map((what): Notice => ({
    code: 'W_IGNORED', places: [headerRange],
    message: () => 'Relay ignores ' + what + ' in a ' + pictureTypes[kind].noun + '.',
    repair: 'Remove it, or keep it for Mermaid.',
  }))
  const graph: PictureGraph = {
    type: 'picture', direction: 'LR', headerRange, title: parts.title || settings.title,
    warnings: inOrder([...settings.warnings, ...leftOut, ...parts.warnings]),
    statements: statements.map(({ range }) => ({ range: locate(range), end: range.end })),
    nodes: [onlyPart(kind, headerRange)], groups: [], edges: [], mentions: [], styles: noStyles(),
    picture: { kind, options: settings.options, own: settings.own, data, source: parts.drawn },
  }
  for (const { type, range } of statements)
    if (type === 'AccTitle' || type === 'AccDescr') addAccessible(graph, { type, range }, source, locate)
  return graph
}
