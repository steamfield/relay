/** Select host-recognized code fences and retain original UTF-16 coordinates. */
import MarkdownIt from 'markdown-it'
import { unified } from 'unified'
import remarkParse from 'remark-parse'

const markdown = new MarkdownIt()
const remark = unified().use(remarkParse)
const normalize = (text) => text.replace(/\r\n?/g, '\n')

function markdownItFences(source) {
  const blocks = []
  let previous = -2
  markdown.parse(source, {}).forEach((token, index) => {
    if (token.type !== 'fence' || token.info.trim().split(/\s+/)[0] !== 'mermaid') return
    const [first, end] = token.map
    blocks.push({ first, end, body: token.content.replace(/\n$/, ''), adjacent: index === previous + 1 })
    previous = index
  })
  return blocks
}

function remarkFences(source) {
  const blocks = []
  function visit(node) {
    let adjacent = false
    for (const child of node.children ?? []) {
      const { start, end } = child.position
      if (child.type === 'code' && child.lang === 'mermaid' && /^(`{3,}|~{3,})/.test(source.slice(start.offset))) {
        blocks.push({ first: start.line - 1, end: end.line, body: normalize(child.value), adjacent })
        adjacent = true
      } else {
        adjacent = false
        if (child.children) visit(child)
      }
    }
  }
  visit(remark.parse(source))
  return blocks
}

function sourceLines(source) {
  const starts = [0]
  for (const match of source.matchAll(/\r\n?|\n/g)) starts.push(match.index + match[0].length)
  return {
    length: starts.length,
    at(row) {
      const start = starts[row]
      if (start === undefined) return
      return { start, text: source.slice(start, starts[row + 1]).replace(/[\r\n]+$/, '') }
    },
  }
}

function resolveBlock(block, lines, direct) {
  const { first, end, body } = block
  const opening = lines.at(first)
  const closing = lines.at(end - 1)
  const marker = direct ? '' : opening.text.match(/`{3,}|~{3,}/)[0]
  const range = {
    start: opening.start,
    end: closing.start + closing.text.length,
    line: first + 1,
    column: 1,
    endLine: end,
    endColumn: closing.text.length + 1,
  }
  const bodyStart = first + (direct ? 0 : 1)
  if (!direct) {
    range.start += opening.text.indexOf(marker)
    range.column += opening.text.indexOf(marker)
  }
  const closed =
    direct ||
    (end > first + 1 &&
      new RegExp('^[ \\t>]*' + marker[0] + '{' + marker.length + ',}[ \\t]*$').test(closing.text))
  const rows = body.split('\n')
  // Hosts discard list and quote prefixes, and can expand a partially consumed tab.
  // Only the literal suffix has an invertible position in the original source.
  function locate({ line, column, start, end }) {
    const index = bodyStart + line - 1
    const row = rows[line - 1]
    const original = lines.at(index)
    if (row === undefined || !original || index >= block.end) return range
    const col = Math.max(1, original.text.length - row.length + column)
    const at = original.start + col - 1
    return { start: at, end: at + end - start, line: index + 1, column: col, endColumn: col + end - start }
  }
  const nul = rows.findIndex((_, index) => lines.at(bodyStart + index)?.text.includes('\0'))
  let control
  if (nul >= 0) {
    const line = lines.at(bodyStart + nul)
    const column = line?.text.indexOf('\0') ?? -1
    if (column >= 0)
      control = {
        start: line.start + column,
        end: line.start + column + 1,
        line: bodyStart + nul + 1,
        column: column + 1,
      }
  }
  return { ...block, closed, range, locate, control }
}

/** Read real Markdown fences, or treat an explicit direct submission as one diagram. */
export function blocks(source, host, direct = false) {
  const original = sourceLines(source)
  const raw = direct
    ? [{ first: 0, end: original.length, body: normalize(source), adjacent: false }]
    : host === 'remark'
      ? remarkFences(source)
      : markdownItFences(source)
  // A host may consume a reference definition without emitting a sibling token.
  for (const [i, block] of raw.entries())
    if (block.adjacent) {
      for (let row = raw[i - 1].end; row < block.first; row++) {
        if (!/^[\s>]*$/.test(original.at(row).text)) block.adjacent = false
      }
    }
  return raw.map((block) => resolveBlock(block, original, direct))
}
