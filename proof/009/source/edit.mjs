/** Verify one source token before a local, revision-checked edit. */
import { blocks } from './markdown.mjs'
import { revisionOf } from './document.mjs'
import { issue, reject } from './diagnostic.mjs'

/**
 * Map one normalized host token back to its exact source spelling, or return null
 * when an unclosed fence, generated indentation or split Unicode scalar prevents it.
 */
export function tokenAt(markdown, host, index, start, end) {
  if (typeof markdown !== 'string' || !markdown.isWellFormed() || !['markdown-it', 'remark'].includes(host))
    return null
  if (![index, start, end].every(Number.isSafeInteger) || index < 0 || start < 0 || end <= start) return null
  const block = blocks(markdown, host)[index]
  if (!block?.closed || end > block.body.length) return null
  const text = block.body.slice(start, end)
  const before = block.body.slice(0, start)
  const column = start - before.lastIndexOf('\n')
  const row = block.body.split('\n')[before.split('\n').length - 1]
  if (!text.isWellFormed() || text.includes('\n') || column <= row.length - row.trimStart().length) return null
  const range = block.locate({ line: before.split('\n').length, column, start, end })
  if (markdown.slice(range.start, range.end) !== text) return null
  return { revision: revisionOf(markdown), text, range }
}

/**
 * Replace the verified occurrence only, preserving all other source bytes.
 * @throws {SourceError} For a stale token or invalid single-line replacement.
 */
export function editToken(markdown, token, replacement) {
  const { start, end } = token?.range ?? {}
  if (
    typeof markdown !== 'string' ||
    typeof replacement !== 'string' ||
    !replacement.isWellFormed() ||
    /[\r\n]/.test(replacement) ||
    ![start, end].every(Number.isSafeInteger) ||
    start < 0 ||
    end <= start ||
    end > markdown.length ||
    typeof token?.text !== 'string' ||
    !token.text.isWellFormed()
  ) {
    reject(issue('E_INPUT', 'Invalid token edit.', 'Select one complete token and a single-line replacement.'))
  }
  if (token.revision !== revisionOf(markdown) || markdown.slice(start, end) !== token.text) {
    reject(issue('E_CONFLICT', 'The document changed before this edit.', 'Read the latest token and retry.'))
  }
  return markdown.slice(0, start) + replacement + markdown.slice(end)
}
