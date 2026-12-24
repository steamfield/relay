/** Select host-recognized code fences and retain original UTF-16 coordinates. */
import MarkdownIt from 'markdown-it'
import { unified } from 'unified'
import remarkParse from 'remark-parse'

const markdown = new MarkdownIt({ html: true }) // Recognize opaque HTML blocks structurally. Never render them.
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
      if (
        child.type === 'code' &&
        child.lang === 'mermaid' &&
        /^(`{3,}|~{3,})/.test(source.slice(start.offset))
      ) {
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
      const raw = source.slice(start, starts[row + 1])
      const text = raw.replace(/[\r\n]+$/, '')
      return { start, text, eol: raw.slice(text.length) }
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
  const written = body.split('\n')
  // Too large to compile, so nothing asks where its characters are.
  const rows = body.length > 32768 ? [] : written
  // A host can include an indented or quoted fence-like final line in the body.
  const closingRun = closing.text.match(/^[ \t>]*(`{3,}|~{3,})[ \t]*$/)?.[1]
  const closed =
    direct ||
    (end > first + 1 && !!closingRun?.startsWith(marker) && (!body || written.length <= end - first - 2))
  const mapping = []
  let control,
    offset = 0
  for (const [i, row] of rows.entries()) {
    const line = bodyStart + i
    if (line >= end - (closed && !direct ? 1 : 0)) break
    const { text, start, eol } = lines.at(line)
    const nul = text.indexOf('\0')
    if (nul !== -1 && !control)
      control = { start: start + nul, end: start + nul + 1, line: line + 1, column: nul + 1 }
    // The parser can turn the end of a list tab into synthetic leading spaces.
    // Only the suffix shared by both strings has an exact inverse.
    let n = 0
    while (n < Math.min(text.length, row.length) && text.at(-1 - n) === row.at(-1 - n)) n++
    const prefix = text.slice(0, text.length - n)
    mapping.push({
      start,
      end: start + text.length,
      line: line + 1,
      prefix,
      eol,
      offset,
      synthetic: row.length - n,
    })
    offset += row.length + 1
  }
  function locate({ line, column, start, end }) {
    const at = mapping[line - 1]
    if (!at || column <= at.synthetic) return range
    const col = at.prefix.length + column - at.synthetic
    const position = at.start + col - 1
    if (position + end - start > at.end) return range
    return {
      start: position,
      end: position + end - start,
      line: at.line,
      column: col,
      endColumn: col + end - start,
    }
  }
  return { ...block, marker, closed, range, locate, control, mapping }
}

/** Read real Markdown fences, or treat an explicit direct submission as one diagram. */
export function blocks(source, host, direct = false) {
  const original = sourceLines(source)
  // A byte order mark would hide a fence on the first line. Offsets still come from the original.
  const text = source.replace(/^\uFEFF/, '')
  const raw = direct
    ? [{ first: 0, end: original.length, body: normalize(text), adjacent: false }]
    : host === 'remark'
      ? remarkFences(text)
      : markdownItFences(text)
  // A host may consume a reference definition without emitting a sibling token.
  for (const [i, block] of raw.entries())
    if (block.adjacent) {
      for (let row = raw[i - 1].end; row < block.first; row++) {
        if (!/^[\s>]*$/.test(original.at(row).text)) block.adjacent = false
      }
    }
  return raw.map((block) => resolveBlock(block, original, direct))
}
