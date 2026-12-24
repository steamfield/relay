/** Size each plate once for the complete story, using the 002 system font envelope. */
import metrics from './advances.json' with { type: 'json' }
import { insideText, oneLine } from '../contract.js'
import { circular, fold, labelLine, sheet, slopeWidth } from '../outline.js'
import { LayoutError } from './error.js'

const graphemes = new Intl.Segmenter('en', { granularity: 'grapheme' })
const title = { size: 15, weight: 600 }
const small = { size: 13, weight: 400 }
const bold = { size: 13, weight: 600 }
const linkText = { size: 12, weight: 600 }
const endText = { size: 12, weight: 400 }
const rowInset = 20 + 84 + 10
const lineGuard = 1
const noteMargin = 12

function advance(text, { size, weight }) {
  const adv = metrics[weight]
  let em = 0
  for (const ch of text.normalize('NFC')) {
    const units = adv[ch.codePointAt(0)]
    if (units !== undefined) em += units / 1000
    else if (/\p{M}/u.test(ch)) em += 0.1
    else if (/\p{Extended_Pictographic}/u.test(ch)) em += 1.5
    else em += 1
  }
  return em * size
}

/** The advance of the longest line, where the author broke the text. */
function longest(text, face) {
  return Math.max(...text.split('\n').map((line) => advance(line, face)))
}

/** Reserve horizontal space in CSS pixels for a link label. */
export function labelWidth(text) {
  return Math.ceil(longest(text, linkText) + lineGuard)
}

/** Text up to this long stays on one line unless its author broke it. */
const shortText = 40
/** The most lines beside a link. The parser refuses more breaks than this leaves room for. */
const mostLines = 5

/**
 * Wraps the text of a link.
 *
 * @param width - How wide a line can be. It grows when the text would take more than five lines.
 */
export function wrapLinkText(text, width) {
  if (!text.includes('\n') && [...text].length <= shortText) return [text]
  const lines = wrap(text, linkText, width)
  return lines.length > mostLines ? wrapLinkText(text, width + 8) : lines
}

/** The size of link text. `rise` is how much taller it is than one line. */
export function sizeOf(lines) {
  return { lines, w: labelWidth(lines.join('\n')), rise: labelLine * (lines.length - 1) }
}

/** Wraps the words at one end of a link, and measures them like link text. */
export function sizeOfEnd(text, width) {
  const lines = wrap(text, endText, width)
  return { lines, w: Math.ceil(longest(lines.join('\n'), endText) + lineGuard), rise: labelLine * (lines.length - 1) }
}

/** The width of a row's name or type. A `strong` one is drawn bolder. */
export function rowWidth(text, strong) {
  return Math.ceil(longest(text, strong ? bold : small) + lineGuard)
}

/** Wraps a row's name or type. */
export function wrapRow(text, width, strong) {
  return wrap(text, strong ? bold : small, width)
}

/** The area link text covers, given the middle of its first baseline. */
export function textArea({ x, y }, { w, rise }) {
  return { x: x - w / 2, y: y - 12, w, h: 16 + rise }
}

/** Starts a line at each break, and wraps every line on its own. */
function wrap(text, face, width) {
  return text.split('\n').flatMap((line) => wrapLine(line, face, width))
}

function wrapLine(text, face, width) {
  const lines = []
  let line = ''
  let used = lineGuard
  let wordBreak = 0
  let identifierBreak = 0
  for (const { segment } of graphemes.segment(text.normalize('NFC'))) {
    const size = advance(segment, face)
    if (size + lineGuard > width) {
      throw new LayoutError('A character is wider than its text area.', 'Shorten the name or widen the diagram.')
    }
    while (used + size > width) {
      const end = segment === ' ' ? line.length : wordBreak || identifierBreak || line.length
      lines.push(line.slice(0, end).trimEnd())
      line = line.slice(end)
      wordBreak = 0
      identifierBreak = Math.max(0, identifierBreak - end)
      used = lineGuard + advance(line, face)
    }
    if (!line && segment === ' ') continue
    used += size
    line += segment
    if (segment === ' ') wordBreak = line.length
    if (/^[-_./]$/u.test(segment)) identifierBreak = line.length
  }
  if (line) lines.push(line)
  return lines
}

/** Narrowest plate that keeps every word of the name on one line. Identifiers may break at separators. */
export function wordWidth(node, snug) {
  const words = node.label.normalize('NFC').split(/(?<=[-_./])|[ \n]/u)
  const width = Math.ceil(Math.max(...words.map((word) => advance(word, nameFace(node)))) + lineGuard)
  const sides = node.shape === 'hexagon' || node.shape === 'slanted' ? 2 * slopeWidth : 0
  return width + sides + titleInset(node, snug)
}

/** Width of a plate whose name wraps only where its author broke it. */
export function nameWidth(node, snug) {
  return Math.ceil(longest(node.label, nameFace(node)) + lineGuard) + titleInset(node, snug)
}

/** Ownership receives the same grapheme-safe wrapping and weight as board names. */
export function ownerText(label, width) {
  return wrap(label, bold, width)
}

/** A note is a remark, so it reads as ordinary text instead of a name. */
const nameFace = (node) => (node.shape === 'note' ? small : title)

/** How much wider and taller a stack is than its front sheet. */
export const sheetsOf = (node) => (node.shape === 'stacked' ? 2 * sheet : 0)

function titleInset(node, snug) {
  if (node.shape === 'note') return noteMargin + fold
  if (node.shape === 'pipe') return 56
  if (node.shape === 'hexagon' || node.shape === 'slanted') return 4
  if (circular(node.shape) || node.shape === 'pill') return 4
  return sheetsOf(node) + (node.kind === 'service' ? 28 : 52) - (snug ? 8 : 0)
}

/** The least width of a part that says what it opens, with its arrow. */
export function footerWidth(node) {
  return node.inside ? Math.ceil(advance(insideText(node.inside), bold)) + 56 + sheetsOf(node) : 0
}

/** Preferred plate width before adapting the ranks to the article. */
export function preferredWidth(node, nodes) {
  const board = node.rows.length > 0
  const min = board ? 272 : node.kind === 'worker' ? 212 : node.kind === 'client' ? 180 : 148
  const content = Math.max(
    longest(node.label, nameFace(node)) + titleInset(node),
    advance(node.subtitle, small) + 28,
    ...node.details.map((text) => advance(text, small) + (board ? 40 : 28)),
    ...node.rows.map((id) => advance(oneLine(nodes.get(id).label), bold) + rowInset),
  )
  return Math.max(min, footerWidth(node), Math.min(board ? 320 : 276, Math.ceil(content + lineGuard)))
}

function boardRows(node, nodes, w, top) {
  return node.rows.map((id) => {
    const lines = wrap(oneLine(nodes.get(id).label), bold, w - rowInset)
    const h = 30 + 18 * (lines.length - 1)
    const row = { id, lines, y: top, h }
    top += h + 8
    return row
  })
}

/**
 * Wrap the plate and place the board rows relative to its top edge.
 * @throws {LayoutError} When a glyph or the fixed status or count area cannot fit.
 */
export function measureBox(node, nodes, w, snug) {
  const board = node.rows.length > 0
  if (w < footerWidth(node) || (node.status && w < 120)) {
    throw new LayoutError('The plate has too little room for its status or count.', 'Widen the diagram.')
  }
  // A name takes a little of its plate's padding before one of its words is broken.
  const close = snug || (wordWidth(node) > w && wordWidth(node, true) <= w)
  const lines = wrap(node.label, nameFace(node), w - titleInset(node, close))
  const subtitle = wrap(node.subtitle, small, w - 28)
  const last = 25 + 20 * (lines.length - 1) + 18 * subtitle.length + (node.status ? 23 : 0)
  const rows = boardRows(node, nodes, w, last + 14)
  const bottom = board ? rows.at(-1).y + rows.at(-1).h : last
  const detailY = bottom + (board ? 29 : 19)
  const details = node.details.map((text) => ({
    text,
    lines: wrap(text, small, w - (board ? 40 : 28)),
  }))
  const count = Math.max(0, ...details.map((detail) => detail.lines.length))
  let h = bottom + (board ? 10 : 17)
  if (count) h = detailY + (count - 1) * 18 + (board ? 19 : 17)
  if (node.inside) h += 28
  return { id: node.id, w, h, lines, subtitle, detailY, details, rows }
}
