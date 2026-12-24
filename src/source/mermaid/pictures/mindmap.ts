/** Reads a mindmap, keeping each topic's depth and leaving decorations out of the drawing. */
import {
  mindmapTokens, MindmapTokenKind, parseMindmap, type MindmapNodeNode,
} from '@mermaid-js/diagram-mindmap/language'
import { pictureTypes } from '../../../picture/kinds.js'
import { fail } from '../../syntax.mjs'
import { checkSyntax, codeOf, locator, type Locate, type Range } from '../parse.js'
import { pictureText } from '../picture-labels.js'
import { checkCount, trimmed } from '../reading.js'
import { commonRepair } from '../repairs.js'
import { readSettings } from '../settings.js'
import { only, pictureGraph, placed, type PictureReader } from './graph.js'

/**
 * Checks the topics Mermaid found, including a blank body that it accepts after a line break.
 * @throws {Error} With a diagnostic at the first problem in the mindmap.
 */
function checkedMindmap(source: string, code: string, header: Range, locate: Locate) {
  const { ast, model, diagnostics } = parseMindmap(source)
  const problem = diagnostics.find(({ severity }) => severity === 'error')
  if (problem?.code === 'MINDMAP_SECOND_ROOT') {
    const topic = ast.children.find(({ range }) => range.start === problem.range.start)!
    fail('E_SYNTAX', locate(problem.range),
      'A mindmap has one topic in the middle, and “' + topic.label.trim() + '” is a second one.',
      'Indent it under the first.')
  }
  const atEnd = problem?.code === 'UNEXPECTED' && problem.range.start === source.length
  if (!model.nodes.length && (!problem || atEnd))
    fail('E_UNSUPPORTED', locate(header), 'This mindmap has no topics.', 'Add a topic below it, such as Our shop.')
  checkSyntax(source, code, locate, placed(diagnostics, header), (issue) =>
    commonRepair(issue) ?? 'Write each topic on its own line, indented under its parent.')
  return { ast, model }
}

/** The parser strips quotes inside a shape. A bare topic only loses quotes around backticks. */
function topicName(node: MindmapNodeNode, range: Range, locate: Locate, ignored: Set<string>) {
  const label = node.label.trim()
  const quoted = /^"`[^`]*`"$/.test(label)
  const text = quoted ? label.slice(2, -2) : label
  const words = quoted ? { start: range.start + 2, end: range.end - 2 } : range
  return pictureText({ text, markdown: true, range: locate(words) }, ignored)
}

/** Mermaid can end a line with a comment before a Unicode separator, which counts as indentation. */
function drawing(code: string, header: Range, nodes: MindmapNodeNode[]) {
  let drawn = only(code, [header, ...nodes.map(({ range }) => range)])
  for (const { range, indent } of nodes) {
    const before = range.start - indent - 1
    if (/[\u2028\u2029]/.test(code.slice(before + 1, range.start)) && drawn[before] === ' ')
      drawn = drawn.slice(0, before) + '\n' + drawn.slice(before + 1)
  }
  return drawn
}

/** Mindmaps. */
export const mindmap: PictureReader = {
  header: /^mindmap(?=[\s;]|$)/, name: 'mindmap', called: 'a mindmap', admitted: true,
  read(source) {
    const locate = locator(source)
    const code = codeOf(source)
    const start = code.length - code.trimStart().length
    const header = { start, end: start + 'mindmap'.length }
    const { ast, model } = checkedMindmap(source, code, header, locate)
    const settings = readSettings('mindmap', source, locate)
    const ignored = new Set<string>()
    // The AST has the range of the whole shape. Its description token has just the words inside.
    const labels = mindmapTokens(source).filter(({ kind }) => kind === MindmapTokenKind.NodeDescr)
    const topics = model.nodes.map(({ depth }, i) => {
      const node = ast.children[i]
      checkCount(i + 1, pictureTypes.mindmap.limits.topics, 'topics', locate(node.range))
      if (node.decorations.some(({ type }) => type === 'Icon')) ignored.add('icons')
      const { start, end } = labels.find(({ range }) =>
        range.start >= node.range.start && range.end <= node.range.end)?.range ?? node.range
      return { depth, name: topicName(node, trimmed(code, start, end), locate, ignored) }
    })
    return pictureGraph({
      source, header, statements: ast.children, locate, settings, ignored, title: '', warnings: [],
      data: { kind: 'mindmap', topics },
      drawn: drawing(code, header, ast.children),
    })
  },
}
