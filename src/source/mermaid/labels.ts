/** Reads a Mermaid label as the plain text it stands for. */
import type { FlowLabelNode } from '@mermaid-js/diagram-flowchart/language'
import { emphasisAt, entityAt, Style } from '@mermaid-js/core/text'
import type { Span } from '../../contract.js'
import { fail } from '../syntax.mjs'
import type { Locate, Range } from './parse.js'

/** The quotes around each way to write a label. */
const quotes = { text: '', string: '"', markdown: '"`' }
const tag = /<[a-z/!?]/i
/** Mermaid starts a new line at a written `\n` too. */
const lineBreak = /[\r\n]|\\n/i
/** A link, an image or a list item, which only a Markdown label can hold. */
const richMarkdown = /\[[^\]]*\]\(|^\s*[-*] /
const escapable = /[!-/:-@[-`{-~]/
/** What Mermaid's decoder gives for a null character or half of a pair. */
const replacement = '\ufffd'

/** Finds the text inside the quotes. A label without quotes keeps the blanks around it. */
function innerRange({ type, range }: FlowLabelNode, source: string): Range {
  const quote = quotes[type]
  if (!quote) return range
  const closing = [...quote].reverse().join('')
  return { start: range.start + quote.length, end: source.lastIndexOf(closing, range.end - closing.length) }
}

/** Decodes each entity once. In a Markdown label it also drops the marks for bold and italic. */
function decoded(written: string, markdown: boolean) {
  let text = ''
  let marked = 0
  for (let at = 0; at < written.length; ) {
    const character = written[at]
    const [meaning, length] = (character === '&' && entityAt(written, at)) || [character, 1]
    if (markdown && character === '\\' && escapable.test(written[at + 1] ?? '')) {
      text += written[at + 1]
      at += 2
      continue
    }
    const marks = markdown && /[*_]/.test(character) ? emphasisAt(written, at, character, marked) : 0
    if (marks) marked ^= marks === 2 ? Style.Bold : Style.Italic
    else text += meaning
    at += marks || length
  }
  return text
}

/**
 * Reads the text of a part, a group or a link.
 *
 * @param limit - The most code points the text can have.
 * @returns The text, which is empty for a label of blanks, and its place inside any quotes.
 * @throws An error with a `diagnostic` at the label when Relay can't show it as one line of text.
 */
export function readLabel(label: FlowLabelNode, limit: number, source: string, locate: Locate) {
  const range: Span = locate(innerRange(label, source))
  const markdown = label.type === 'markdown'
  if (tag.test(label.text) || lineBreak.test(label.text) || (markdown && richMarkdown.test(label.text)))
    fail(
      'E_UNSUPPORTED',
      range,
      'Relay can’t draw tags, line breaks, links or lists in a label yet.',
      'Write the label as one line of plain text.',
    )
  const text = decoded(label.text.replaceAll('\t', ' '), markdown)
  if (/[\x00-\x1f\x7f]/.test(text) || (text.includes(replacement) && !label.text.includes(replacement)))
    fail('E_SYNTAX', range, 'A label can’t hold a control character.', 'Remove the entity code for it.')
  const shown = text.trim()
  if ([...shown].length > limit)
    fail('E_LIMIT', range, 'Text exceeds ' + limit + ' code points.', 'Shorten the text.')
  return { text: shown, range }
}
