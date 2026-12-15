/** Source edits are in-memory operations on a specific Markdown revision. */
import { failure, freeze, success, type Result, type Span } from '../contract.js'
import { compileDocument, type Block, type Document, type Host } from './document.js'

export interface Token {
  markdown: string
  host: Host
  revision: string
  index: number
  start: number
  end: number
  text: string
  range: Span
}

function invalid() {
  return failure(
    'E_INPUT',
    'The edit has no exact source range.',
    'Select a complete literal token or edit the Markdown directly.',
  )
}
function stale() {
  return failure(
    'E_CONFLICT',
    'The source or fence changed.',
    'Read the current block before applying this edit.',
  )
}

function validText(text: unknown): text is string {
  return typeof text === 'string' && text.length <= 32768 && text.isWellFormed() && !text.includes('\0')
}

/** Map a half-open UTF-16 body span to a verified literal token in the source. */
export function tokenAt(markdown: string, host: Host, index: number, start: number, end: number): Result<Token> {
  if (!['markdown-it', 'remark'].includes(host)) return invalid()
  const result = compileDocument(markdown, { host })
  if (!result.ok) return result
  return mapToken(result.value, index, start, end)
}

function mapToken(document: Document, index: number, start: number, end: number): Result<Token> {
  if (![index, start, end].every(Number.isSafeInteger) || index < 0 || start < 0 || end <= start) return invalid()
  const { markdown, host, blocks, revision } = document
  const block = blocks[index]
  if (!block?.closed || end > block.body.length) return invalid()
  const text = block.body.slice(start, end)
  if (!validText(text) || text.includes('\n')) return invalid()
  const row = block.mapping.findLast((r) => r.offset <= start)
  if (!row || start - row.offset < row.synthetic) return invalid()
  const column = row.prefix.length + start - row.offset - row.synthetic + 1
  const at = row.start + column - 1
  if (at + text.length > row.end || markdown.slice(at, at + text.length) !== text) return invalid()
  return success(
    freeze({
      markdown,
      host,
      index,
      start,
      end,
      revision,
      text,
      range: { start: at, end: at + text.length, line: row.line, column, endColumn: column + text.length },
    }),
  )
}

/** Reject closing-fence injection or any parse that would reinterpret adjacent content. */
function verify(
  markdown: string,
  host: Host,
  index: number,
  original: Block,
  body: string,
  change: number,
): Result<string> {
  const next = compileDocument(markdown, { host })
  if (!next.ok) return next
  const block = next.value.blocks[index]
  if (
    !block?.closed ||
    block.range.start !== original.range.start ||
    block.range.end !== original.range.end + change ||
    block.body !== body ||
    block.marker !== original.marker
  )
    return stale()
  return success(markdown)
}

/** Replace a token only when its complete source revision and exact mapped range still match. */
export function editToken(markdown: string, token: Token, replacement: string): Result<string> {
  if (!validText(replacement) || /[\r\n]/.test(replacement) || typeof markdown !== 'string' || !token?.range)
    return invalid()
  if (token.markdown !== markdown) return stale()
  const { host, index, start, end } = token
  if (!['markdown-it', 'remark'].includes(host)) return invalid()
  const current = compileDocument(markdown, { host })
  if (!current.ok) return current
  const fresh = mapToken(current.value, index, start, end)
  if (!fresh.ok) return fresh
  const { range, text, revision } = fresh.value
  if (
    text !== token.text ||
    revision !== token.revision ||
    token.range.start !== range.start ||
    token.range.end !== range.end
  )
    return stale()
  const block = current.value.blocks[index]
  const body = block.body.slice(0, start) + replacement + block.body.slice(end)
  const edited = markdown.slice(0, range.start) + replacement + markdown.slice(range.end)
  return verify(edited, host, index, block, body, replacement.length - text.length)
}

/** Rebuild a normalized fence body using the original quote, list, tab and newline prefixes. */
export function editBlock(
  markdown: string,
  document: Document,
  index: number,
  replacement: string,
): Result<string> {
  if (
    !validText(replacement) ||
    !Number.isSafeInteger(index) ||
    index < 0 ||
    typeof markdown !== 'string' ||
    !Array.isArray(document?.blocks)
  )
    return invalid()
  if (document.markdown !== markdown) return stale()
  const { host } = document
  const current = compileDocument(markdown, { host })
  if (!current.ok) return current
  const block = current.value.blocks[index]
  if (!block?.closed || !block.mapping.length || !block.marker) return invalid()
  if (
    current.value.revision !== document.revision ||
    block.range.start !== document.blocks[index]?.range?.start ||
    block.body !== document.blocks[index]?.body
  )
    return stale()
  const body = replacement.replace(/\r\n?/g, '\n')
  const source: string[] = []
  const last = block.mapping.at(-1)!
  for (const [i, line] of body.split('\n').entries()) {
    const row = block.mapping[i] ?? last
    if (!line.startsWith(' '.repeat(row.synthetic))) return invalid()
    source.push(row.prefix + line.slice(row.synthetic) + row.eol)
  }
  const start = block.mapping[0].start,
    end = last.end + last.eol.length
  const edited = markdown.slice(0, start) + source.join('') + markdown.slice(end)
  return verify(edited, host, index, block, body, edited.length - markdown.length)
}
