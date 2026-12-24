/**
 * Reads the words of a picture's labels as Mermaid draws them. Its own layout of a label would answer too, but adds
 * 10 KB to everything that checks a document.
 */
import { emphasisAt, entityAt, labelSource, markdownLines, Style } from '@mermaid-js/core/text'
import type { Span } from '../../contract.js'
import { fail } from '../syntax.mjs'

const textLimit = 80
const bullets = ['• ', '◦ ']
const lineBreak = /<br\s*\/?>|\r\n?|\n/i
/** Tags Mermaid draws as a style, so nobody sees them. */
const styleTag = /<\/?(?:br|b|strong|i|em|sub|sup|u|ins|s|strike|del)(?:\s[^<>]*)?\/?>/iy
const openAnchor = /<a(?:\s[^<>]*)?>/iy
const closeAnchor = /<\/a\s*>/iy
/** `[words](address "title")`, where the address can have one pair of brackets in it. */
const markdownLink = /\[([^[\]]+)\]\([ \t]*(?:<[^<>\n]+>|(?:[^()<\s]|\([^()\s]*\))+)(?:[ \t]+(?:"[^"\n]*"|'[^'\n]*'))?[ \t]*\)/y
const escapable = /[!-/:-@[-`{-~]/

/** What Mermaid shows as it's written. Any other word in angle brackets, such as `<name>`, is only text. */
const leftOut: [what: string, written: RegExp][] = [
  ['math', /\$\$[^$]+\$\$/],
  ['icons', /fa[bdklrs]?:fa-\w/],
  ['HTML', new RegExp(
    '<\\/?(?:blockquote|button|code|dd|div|dl|dt|font|form|h[1-6]|header|hr|iframe|img|input|kbd|label|li|main|mark' +
      '|nav|ol|p|pre|script|section|small|span|style|svg|table|tbody|td|th|thead|tr|ul)(?:[\\s/][^<>]*)?>', 'i',
  )],
]

/** A label after the parser: without its quotes, and with entities written as `&amp;`. */
export interface PictureLabel {
  text: string
  /** Whether it was in Markdown's backticks, which are already gone. */
  markdown: boolean
  /** Where its words are in the source. */
  range: Span
  /** Whether to keep its line breaks. Otherwise its words are on one line. */
  keepsLines?: boolean
}

function matchAt(pattern: RegExp, text: string, at: number) {
  pattern.lastIndex = at
  return pattern.exec(text)
}

/** What reading a label has found so far. A link can start on one line and end on the next. */
interface Reading {
  markdown: boolean
  linked: boolean
  ignored: Set<string>
}

/** Reads the tag, link, image, code or escape that starts here: the words it shows, and its length in the source. */
function readMarkup(line: string, at: number, reading: Reading): [words: string, length: number] | undefined {
  const { markdown, linked, ignored } = reading
  const character = line[at]
  if (character === '<') {
    const anchor = matchAt(linked ? closeAnchor : openAnchor, line, at)
    if (anchor) {
      reading.linked = !linked
      ignored.add('links')
    }
    const tag = anchor ?? matchAt(styleTag, line, at)
    return tag ? ['', tag[0].length] : undefined
  }
  if (!markdown) return
  // Code is drawn like the words around it, with nothing in it read as markup.
  const end = character === '`' ? line.indexOf('`', at + 1) : -1
  if (end > at + 1) return [line.slice(at + 1, end), end + 1 - at]
  if (character === '\\' && escapable.test(line[at + 1] ?? '')) return [line[at + 1], 2]
  // Mermaid shows an image as it's written.
  const image = character === '!' && matchAt(markdownLink, line, at + 1)
  if (image) return ['!' + image[0], image[0].length + 1]
  const link = character === '[' && !linked && matchAt(markdownLink, line, at)
  if (!link) return
  ignored.add('links')
  return [readLine(link[1], reading), link[0].length]
}

/** Reads one line, without its tags and marks and with each entity as its character. */
function readLine(line: string, reading: Reading): string {
  let words = ''
  let marked = 0
  for (let at = 0; at < line.length; ) {
    const character = line[at]
    const marks = reading.markdown && /[*_]/.test(character) ? emphasisAt(line, at, character, marked) : 0
    if (marks) {
      marked ^= marks === 2 ? Style.Bold : Style.Italic
      at += marks
      continue
    }
    const entity = character === '&' ? entityAt(line, at) : undefined
    const [shown, length] = entity ?? readMarkup(line, at, reading) ?? [character, 1]
    words += shown
    at += length
  }
  return words
}

/**
 * Returns the words of a label, on one line unless it keeps its own. Tags Mermaid doesn't draw stay as the text they are, and Markdown marks
 * go.
 *
 * @param ignored - Takes the kinds of things in the label that Relay leaves out, such as `math`.
 * @throws An error with a `diagnostic` at a label of more than 80 characters.
 */
export function pictureText(
  { text: written, markdown: marked, range, keepsLines }: PictureLabel, ignored: Set<string>,
): string {
  const { text, markup } = labelSource(written, { markdown: marked })
  const markdown = markup === 'markdown'
  for (const [what, pattern] of leftOut) if (pattern.test(text)) ignored.add(what)
  const reading = { markdown, linked: false, ignored }
  const lines = markdown ? markdownLines(text) : text.split(lineBreak).map((source) => ({ source, bullet: undefined }))
  const words = lines
    .map(({ source, bullet }) =>
      (bullet === undefined ? '' : bullets[bullet]) + readLine(source, reading))
    // A soft hyphen shows only where a line breaks, and a drawing has no control characters.
    .map((line) => line.replace(/[^\S\u00a0]+/g, ' ').replace(/[\p{Cc}\u00ad]/gu, '').trim())
    .join(keepsLines ? '\n' : ' ').replace(/ +/g, ' ').trim()
  if ([...words].length > textLimit)
    fail('E_LIMIT', range, 'Text exceeds ' + textLimit + ' code points.', 'Shorten the text.')
  return words
}
