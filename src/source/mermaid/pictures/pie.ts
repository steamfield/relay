/** Reads a pie chart: its slices, its title and what Relay says about its mistakes. */
import {
  parsePie as parseSlices, type PieDocument, type PieSliceNode, type PieStatementNode, type PieTextNode,
} from '@mermaid-js/diagram-pie/language'
import type { Span } from '../../../contract.js'
import { pictureTypes } from '../../../picture/kinds.js'
import { thenLines, type Notice } from '../../notices.js'
import { fail } from '../../syntax.mjs'
import { checkSyntax, codeOf, locator, type Locate, type Range } from '../parse.js'
import { pictureText } from '../picture-labels.js'
import { checkCount, notices, trimmed } from '../reading.js'
import { commonRepair, type Problem } from '../repairs.js'
import { readSettings } from '../settings.js'
import { only, pictureGraph, placed, type PictureGraph, type PictureReader } from './graph.js'

/** A pie chart Mermaid accepted. */
interface PieTree {
  document: PieDocument
  model: ReturnType<typeof parseSlices>['model']
  /** The source with front matter, directives and comments blanked. */
  code: string
  /** The first line's `pie` or `pie showData`. */
  header: Range
  locate: Locate
}

/** Gives a repair for a statement Mermaid can't read. */
function repair(problem: Problem): string {
  const { expected } = problem
  if (expected?.some((text) => text.startsWith('`:` and')))
    return 'Put a colon before the value, as in "Late parcel" : 42.'
  if (expected?.some((text) => text.startsWith('a value'))) return 'Write a value such as 42 or 3.5.'
  return commonRepair(problem) ?? 'Write each slice on its own line, as in "Late parcel" : 42.'
}

/** @throws An error with a diagnostic at the first problem Mermaid reports. */
function parsePie(source: string): PieTree {
  const locate = locator(source)
  const code = codeOf(source)
  const { ast, model, diagnostics } = parseSlices(source)
  const header = ast.children.find(({ type }) => type === 'Header')?.range
  const problem = diagnostics.find(({ severity }) => severity === 'error')
  if (problem?.code === 'PIE_NEGATIVE_VALUE')
    fail('E_SYNTAX', locate(problem.range), 'A slice can’t be less than 0.', 'Write a value of 0 or more.')
  checkSyntax(source, code, locate, placed(diagnostics, header), repair)
  return { document: ast, model, code, header: header!, locate }
}

const isSlice = (node: PieStatementNode): node is PieSliceNode => node.type === 'Slice'
const isTitle = (node: PieStatementNode): node is PieTextNode => node.type === 'Title'

/**
 * Lists the slices Mermaid draws, in source order.
 * @throws A positioned diagnostic for a pie with nothing to draw, or with too much.
 */
function readSlices({ document, model, locate }: PieTree, header: Span, ignored: Set<string>) {
  const written = new Map(document.children.filter(isSlice).map((node) => [node.id, node]))
  if (!model.sections.length)
    fail('E_UNSUPPORTED', header, 'This pie chart has no slices.', 'Add a line such as "Late parcel" : 42.')
  const slices = model.sections.map(({ astId, label, markdown = false, value }, index) => {
    const { range, labelRange } = written.get(astId)!
    checkCount(index + 1, pictureTypes.pie.limits.slices, 'slices', locate(range))
    const quote = markdown ? 2 : 1
    const name = pictureText({
      text: markdown ? label.slice(1, -1) : label, markdown,
      range: locate({ start: labelRange.start + quote, end: labelRange.end - quote }),
    }, ignored)
    // Mermaid accepts -0.
    return { name, value: value || 0 }
  })
  if (slices.every(({ value }) => value === 0))
    fail(
      'E_UNSUPPORTED', locate(written.get(model.sections[0].astId)!.valueRange),
      'Every slice of this pie chart is 0.', 'Give at least one a value above 0.',
    )
  return slices
}

/** One warning for each name that is used again, with every line that repeats it. */
function repeatedSlices({ document, model, locate }: PieTree, slices: { name: string }[]): Notice[] {
  const drawn = new Set(model.sections.map(({ astId }) => astId))
  const names = new Map(model.sections.map(({ label }, index) => [label, slices[index].name]))
  const repeats = new Map<string, Span[]>()
  for (const node of document.children.filter(isSlice)) {
    if (drawn.has(node.id)) continue
    const name = names.get(node.label)
    if (name !== undefined) repeats.set(name, [...(repeats.get(name) ?? []), locate(node.range)])
  }
  return [...repeats].map(([name, places]) => ({
    code: 'W_IGNORED', places, message: thenLines('Relay draws only the first slice called “' + name + '”.'),
    repair: 'Give each slice its own name.',
  }))
}

/** The last title wins, even an empty one, which leaves the title to the front matter. */
function readTitle({ document, locate, code }: PieTree, ignored: Set<string>) {
  const title = document.children.findLast(isTitle)
  if (!title) return ''
  const range = locate(trimmed(code, title.range.start + 'title'.length, title.range.end))
  return pictureText({ text: title.text, markdown: false, range }, ignored)
}

function readPie(source: string): PictureGraph {
  const tree = parsePie(source)
  const { document, model, code, header, locate } = tree
  const settings = readSettings('pie', source, locate)
  const ignored = new Set<string>()
  const slices = readSlices(tree, locate(header), ignored)
  const tooLarge = model.warnings.filter(({ code }) => code === 'PIE_VALUE_TOO_LARGE')
  return pictureGraph({
    source, header, statements: document.children, locate, settings, ignored,
    title: readTitle(tree, ignored), data: { kind: 'pie', ...(model.showData && { showsValues: true }), slices },
    drawn: only(code, [header, ...document.children.filter(isSlice).map(({ range }) => range)]),
    warnings: [...repeatedSlices(tree, slices), ...notices(tooLarge, locate)],
  })
}

/** Pie charts. */
export const pie: PictureReader = {
  header: /^pie(?=[\s:;]|$)/, name: 'pie', called: 'a pie chart', admitted: true, read: readPie,
}
