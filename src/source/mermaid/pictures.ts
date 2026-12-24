/** Reads the types Mermaid draws into a view with one part, which nobody wrote. */
import type { PieSliceNode, PieStatementNode, PieTextNode } from '@mermaid-js/diagram-pie/language'
import type { Picture, PictureKind, Span } from '../../contract.js'
import { pictureNames, pictureTypes } from '../../picture/kinds.js'
import { inOrder, thenLines, type Notice } from '../notices.js'
import { fail } from '../syntax.mjs'
import { addAccessible } from './accessible.js'
import type { Graph } from './flowchart.js'
import { parsePie, type PieTree, type Range } from './parse.js'
import { pictureText } from './picture-labels.js'
import { checkCount, notices, trimmed } from './reading.js'
import { readSettings } from './settings.js'
import { noStyles } from './styles.js'

/** A picture before Relay commands. Its one node is called `picture` and has the header's range. */
export interface PictureGraph extends Graph {
  type: 'picture'
  picture: Picture
}

const isSlice = (node: PieStatementNode): node is PieSliceNode => node.type === 'Slice'
const isTitle = (node: PieStatementNode): node is PieTextNode => node.type === 'Title'

/** Blanks everything outside these ranges, which are in source order, so each token keeps its place. */
function only(code: string, ranges: Range[]) {
  const blank = (text: string) => text.replace(/[^\r\n]/g, ' ')
  let kept = ''
  for (const { start, end } of ranges) kept += blank(code.slice(kept.length, start)) + code.slice(start, end)
  return kept + blank(code.slice(kept.length))
}

/** The part Relay makes, so a picture can be opened and checked as every other view is. */
const onlyPart = (kind: PictureKind, header: Span): Graph['nodes'][number] => ({
  id: 'picture', label: pictureNames[kind], shape: 'square', group: null,
  idRange: header, range: header, declared: false,
})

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
    checkCount(index + 1, pictureTypes.pie!.limits.slices, 'slices', locate(range))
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

/**
 * Reads a pie chart. The other types come in the next phase.
 *
 * @throws An error with a `diagnostic` at the exact token.
 */
export function readPicture(source: string): PictureGraph {
  const tree = parsePie(source)
  const { document, model, code, header, locate } = tree
  const headerRange = locate(header)
  const { title, options, own, warnings } = readSettings('pie', source, locate)
  const ignored = new Set<string>()
  const slices = readSlices(tree, headerRange, ignored)
  const graph: PictureGraph = {
    type: 'picture', direction: 'LR', headerRange, title: readTitle(tree, ignored) || title, warnings,
    statements: document.children.map(({ range }) => ({ range: locate(range), end: range.end })),
    nodes: [onlyPart('pie', headerRange)], groups: [], edges: [], mentions: [], styles: noStyles(),
    picture: {
      kind: 'pie', options, own, data: { kind: 'pie', slices },
      source: only(code, [header, ...document.children.filter(isSlice).map(({ range }) => range)]),
    },
  }
  for (const { type, range } of document.children)
    if (type === 'AccTitle' || type === 'AccDescr') addAccessible(graph, { type, range }, source, locate)
  const leftOut = [...ignored].map((what): Notice => ({
    code: 'W_IGNORED', places: [headerRange],
    message: () => 'Relay ignores ' + what + ' in a ' + pictureTypes.pie!.noun + '.',
    repair: 'Remove it, or keep it for Mermaid.',
  }))
  const tooLarge = model.warnings.filter(({ code }) => code === 'PIE_VALUE_TOO_LARGE')
  graph.warnings = inOrder([...warnings, ...leftOut, ...repeatedSlices(tree, slices), ...notices(tooLarge, locate)])
  return graph
}
