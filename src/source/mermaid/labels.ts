/** Reads a Mermaid label as the plain text it stands for. */
import type { FlowLabelNode } from '@mermaid-js/diagram-flowchart/language'
import { emphasisAt, entityAt, Style } from '@mermaid-js/core/text'
import type { Span } from '../../contract.js'
import { shortLabel } from '../../payload/limits.js'
import { fail } from '../syntax.mjs'
import type { Locate, Range } from './parse.js'
import { withoutFormatting } from './tags.js'

/** The quotes around each way to write a label. */
const quotes = { text: '', string: '"', markdown: '"`' }
const breakTag = /<br[ \t]*\/?>/gi
/** Mermaid starts a new line at a written `\n` too. */
const lineBreak = /[\r\n]|\\n/i
/** A link, an image or a list item, which only a Markdown label can hold. */
const richMarkdown = /\[[^[\]]*\]\(|^\s*[-*] /
const escapable = /[!-/:-@[-`{-~]/
/** Link text covers part of the drawing, so it stays small enough to go beside its line. */
const linkLines = 5
/** What Mermaid's decoder gives for a null character or half of a pair, and the two ways to ask for it by number. */
const replacement = '\ufffd'
const ownReplacement = /^&#(0*65533|x0*fffd);$/i

/** A label without its quotes, before entities and Markdown marks are read. */
export interface WrittenText {
  text: string
  markdown: boolean
  range: Range
}

/** Finds the text inside the quotes. A label without quotes keeps the blanks around it. */
function innerRange({ type, range }: FlowLabelNode, source: string): Range {
  const quote = quotes[type]
  if (!quote) return range
  const closing = [...quote].reverse().join('')
  return { start: range.start + quote.length, end: source.lastIndexOf(closing, range.end - closing.length) }
}

/** Whether an entity stands for a control character, a line break included, or for no character at all. */
const unusable = (entity: string, meaning: string) =>
  /\p{Cc}/u.test(meaning) || (meaning === replacement && !ownReplacement.test(entity))

/**
 * Decodes each entity once. In a Markdown label it also drops the marks for bold and italic.
 *
 * @returns Nothing when an entity has no character a label can hold.
 */
function decoded(written: string, markdown: boolean) {
  let text = ''
  let marked = 0
  for (let at = 0; at < written.length; ) {
    const character = written[at]
    const entity = character === '&' && entityAt(written, at)
    const [meaning, length] = entity || [character, 1]
    if (entity && unusable(written.slice(at, at + length), meaning)) return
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

const written = (label: FlowLabelNode, source: string): WrittenText => ({
  text: label.text,
  markdown: label.type === 'markdown',
  range: innerRange(label, source),
})

/** Drops the blanks around each line, and the lines with nothing else. */
const withoutBlanks = (text: string) =>
  text
    .split('\n')
    .map((line) => line.trim())
    .filter(Boolean)
    .join('\n')

/** Reads text whose breaks are already a `\n`, and refuses what Relay can't show. */
function shown({ text: source, markdown, range }: WrittenText, limit: number, repair: string, locate: Locate) {
  const at: Span = locate(range)
  const plain = withoutFormatting(source)
  if (plain === undefined || (markdown && richMarkdown.test(plain)))
    fail('E_UNSUPPORTED', at, 'Relay can’t draw this tag, link or list in a label yet.', repair)
  const text = decoded(plain.replaceAll('\t', ' '), markdown)
  if (text === undefined || /[^\P{Cc}\n]/u.test(text))
    fail('E_SYNTAX', at, 'A label can’t hold a control character.', 'Remove the entity code for it.')
  const label = withoutBlanks(text)
  if ([...label].length > limit)
    fail('E_LIMIT', at, 'Text exceeds ' + limit + ' code points.', 'Shorten the text.')
  return { text: label, range: at }
}

/**
 * Reads text that stays on one line, such as the title of a group.
 *
 * @param limit - The most code points the text can have.
 * @returns The text, which is empty for a label of blanks, and its place inside any quotes.
 * @throws An error with a `diagnostic` at the label when Relay can't show it as one line of text.
 */
export function readLabel(label: FlowLabelNode, limit: number, source: string, locate: Locate) {
  const text = written(label, source)
  const repair = 'Write the label as one line of plain text.'
  if (lineBreak.test(text.text))
    fail('E_UNSUPPORTED', locate(text.range), 'Relay can’t draw a line break in this label.', repair)
  return shown(text, limit, repair, locate)
}

/**
 * Reads text that can have several lines. Each `<br/>` between two of them becomes a `\n`.
 *
 * @param limit - The most code points the text can have, with one for each break.
 * @returns The text, which is empty when it has only blanks and breaks, and its place inside any quotes.
 * @throws An error with a `diagnostic` at the label when it holds anything but text and breaks.
 */
export function readLines(text: WrittenText, limit: number, locate: Locate) {
  const repair = 'Write plain text, with <br/> for a new line.'
  const lines = text.text.replace(/\r\n?|\\n/gi, '\n').replace(breakTag, '\n')
  return shown({ ...text, text: lines }, limit, repair, locate)
}

/** Reads the name of a part from its brackets, as `readLines` does. */
export function readName(label: FlowLabelNode, limit: number, source: string, locate: Locate) {
  return readLines(written(label, source), limit, locate)
}

/**
 * Reads the text of a link, as `readLines` does.
 *
 * @throws An error with a `diagnostic` at the label when it's too long, or has more lines than fit beside a link.
 */
export function readLinkText(label: FlowLabelNode, source: string, locate: Locate) {
  const read = readLines(written(label, source), shortLabel, locate)
  if (read.text.split('\n').length > linkLines)
    fail('E_LIMIT', read.range, 'Link text has more than ' + linkLines + ' lines.', 'Remove a line break.')
  return read
}
