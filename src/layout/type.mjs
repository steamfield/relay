/** Size each plate once for the complete story, using the 002 system font envelope. */
import metrics from './advances.json' with { type: 'json' }
import { LayoutError } from './error.js'

const graphemes = new Intl.Segmenter('en', { granularity: 'grapheme' })
const title = { size: 15, weight: 600 }
const small = { size: 13, weight: 400 }
const bold = { size: 13, weight: 600 }
const rowInset = 20 + 84 + 10
const lineGuard = 1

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

/** Reserve horizontal space in CSS pixels for a link label. */
export function labelWidth(text) {
  return Math.ceil(advance(text, { size: 12, weight: 600 }) + lineGuard)
}

function wrap(text, face, width) {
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
  const words = node.label.normalize('NFC').split(/(?<=[-_./])| /u)
  return Math.ceil(Math.max(...words.map((word) => advance(word, title))) + lineGuard) + titleInset(node, snug)
}

/** Width of a plate whose whole name fits on one line. */
export function nameWidth(node, snug) {
  return Math.ceil(advance(node.label, title) + lineGuard) + titleInset(node, snug)
}

/** Ownership receives the same grapheme-safe wrapping and weight as board names. */
export function ownerText(label, width) {
  return wrap(label, bold, width)
}

function titleInset(node, snug) {
  return (node.kind === 'service' ? 28 : 52) - (snug ? 8 : 0)
}

function footerWidth(node) {
  return node.inside ? Math.ceil(advance(node.inside + ' inside', bold)) + 56 : 0
}

/** Preferred plate width before adapting the ranks to the article. */
export function preferredWidth(node, nodes) {
  const board = node.rows.length > 0
  const min = board ? 272 : node.kind === 'worker' ? 212 : node.kind === 'client' ? 180 : 148
  const content = Math.max(
    advance(node.label, title) + titleInset(node),
    advance(node.subtitle, small) + 28,
    ...node.details.map((text) => advance(text, small) + (board ? 40 : 28)),
    ...node.rows.map((id) => advance(nodes.get(id).label, bold) + rowInset),
  )
  return Math.max(min, footerWidth(node), Math.min(board ? 320 : 276, Math.ceil(content + lineGuard)))
}

function boardRows(node, nodes, w, top) {
  return node.rows.map((id) => {
    const lines = wrap(nodes.get(id).label, bold, w - rowInset)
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
  const lines = wrap(node.label, title, w - titleInset(node, snug))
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
