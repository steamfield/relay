/** Measures the contents of a sequence block together, then places its branches in source order. */
import type { Geometry, Rect, SequenceGeometry, SequenceItem, View } from '../contract.js'
import { messageLine } from '../outline.js'
import { branchWords, endWords, notTaken } from '../sequence-words.js'
import { LayoutError } from './error.js'
import { textWidth } from './measure.mjs'
import { besideLoop, messageWidth, phoneWidth, textMargin, type Columns, type Message } from './sequence-columns.js'
import { placeState, stateSpan } from './sequence-states.js'
import { ownerText } from './type.mjs'

type Block = Extract<SequenceItem, { type: 'block' }>
type Note = Extract<SequenceItem, { type: 'note' }>
type Busy = Extract<SequenceItem, { type: 'busy' }>
type Span = { left: number; right: number }

const framePad = 14
const notePad = 24
const noteGap = 14
const reach = 74

/** Lists blocks and their contents in reading order for the horizontal measurements. */
export function inOrder(items: SequenceItem[]): SequenceItem[] {
  return items.flatMap((item) => {
    if (item.type === 'block') return [item, ...item.branches.flatMap((branch) => inOrder(branch.items))]
    if (item.type === 'ground') return inOrder(item.items)
    return [item]
  })
}

function noteSpan(note: Note, columns: Columns, level?: number): Span {
  const { x } = columns
  const { left, right } = level === undefined ? { left: -Infinity, right: Infinity } : bounds(columns, level)
  const first = x.get(note.parts[0])
  const last = x.get(note.parts.at(-1)!)
  if (first === undefined || last === undefined)
    throw new LayoutError('A note points to an unknown participant.', 'Use a name from this sequence.')
  let room = Math.min(phoneWidth, right - left)
  if (!columns.names && note.side !== 'over') {
    const beside = note.side === 'left' ? first - left : right - first
    room = Math.min(room, Math.max(notePad + 24, beside - textMargin))
  }
  const width = Math.min(room, textWidth(note.text) + notePad)
  let start = Math.round((first + last - width) / 2)
  if (note.side === 'left') start = first - textMargin - width
  if (note.side === 'right') start = first + textMargin
  start = Math.max(left, Math.min(right - width, start))
  return { left: start, right: start + width }
}

/**
 * Makes room beyond the outer lifelines before any rows or groups are drawn.
 *
 * @throws {LayoutError} When a note names a missing participant.
 */
export function reserveMargins(view: View, items: SequenceItem[], columns: Columns, width: number) {
  if (columns.names) return
  let left = 0
  let right = columns.width
  for (const item of items) {
    // A lone participant still needs room for the prefix of a heading four frames deep.
    if (item.type === 'block') right = Math.max(right, phoneWidth)
    if (item.type === 'note') {
      const span = noteSpan(item, columns)
      left = Math.min(left, span.left - framePad)
      right = Math.max(right, span.right + framePad)
    } else if (item.type === 'end') {
      const name = view.nodes.find((node) => node.id === item.part)!.label
      right = Math.max(right, columns.x.get(item.part)! + framePad + textWidth(endWords(name)) + 8)
    }
  }
  for (const box of columns.boxes) {
    box.x -= left
    columns.x.set(box.id, box.x + box.w / 2)
  }
  columns.width = Math.max(columns.width - left, Math.min(width, right - left))
}

/** The row cursor and the marks shared across branches, including bars that stay open between them. */
export interface Rows {
  view: View
  columns: Columns
  messages: Map<string, Message>
  sequence: SequenceGeometry
  routes: Geometry['routes']
  active: Map<string, Rect[]>
  y: number
  created?: string
  lastMessage: Map<string, string>
  place: (rows: Rows, message: Message, level: number, next?: SequenceItem) => void
}

/** A ground spans the available width. A phone leaves six extra pixels on the right for the color. */
function bounds({ width, names }: Columns, level: number): Span {
  const left = names ? 1 + level * 6 : framePad + level * 12
  return { left, right: width - left - (names ? 6 : 0) }
}

function itemSpan(rows: Rows, item: SequenceItem, level: number): Span | undefined {
  const { columns, messages } = rows
  if (item.type === 'ground') return bounds(columns, level)
  if (item.type === 'block') {
    const span = blockSpan(rows, item, level)
    return { left: span.left - 12, right: span.right + 12 }
  }
  if (item.type === 'note') {
    const { left, right } = noteSpan(item, columns, level)
    return { left: left - 12, right: right + 12 }
  }
  if (item.type === 'state') {
    const { x, w } = stateSpan(rows, item, bounds(columns, level))
    return { left: x - 12, right: x + w + 12 }
  }
  if (item.type === 'create') {
    const box = columns.boxes.find((box) => box.id === item.part)!
    return { left: box.x - 8, right: box.x + box.w + 8 }
  }
  if (item.type === 'end') return { left: columns.x.get(item.part)! - reach, right: columns.width }
  if (item.type !== 'message') return
  const { edge, number } = messages.get(item.key)!
  const a = columns.x.get(edge.from)!
  const b = columns.x.get(edge.to)!
  const loop = a === b ? besideLoop + messageWidth(edge.label.split('\n'), number) + 8 : 0
  return { left: Math.min(a, b) - reach, right: Math.max(a, b) + Math.max(reach, loop) }
}

function blockSpan(rows: Rows, block: Block, level: number): Span {
  const room = bounds(rows.columns, level)
  if (rows.columns.names) return room
  let left = Infinity
  let right = -Infinity
  let heading = 0
  for (const [i, branch] of block.branches.entries()) {
    const prefix = branchWords(block.kind, i, block.branches.length, branch.text)
    const suffix = branch.taken === false ? notTaken : ''
    heading = Math.max(heading, textWidth(prefix + branch.text + suffix) + 2 * framePad)
    for (const item of branch.items) {
      const span = itemSpan(rows, item, level + 1)
      if (!span) continue
      left = Math.min(left, span.left)
      right = Math.max(right, span.right)
    }
  }
  if (!Number.isFinite(left)) return room
  left = Math.max(room.left, left)
  right = Math.min(room.right, right)
  const w = Math.min(room.right - room.left, Math.max(right - left, heading))
  left = Math.max(room.left, Math.min(left, room.right - w))
  return { left, right: left + w }
}

/** The prefix takes room only on the first line. The renderer supplies it again. */
function headingLines(text: string, prefix: string, room: number): string[] {
  if (!text) return []
  const written = text.normalize('NFC').trim()
  if (textWidth(prefix + written) <= room) return written.split('\n')
  const first = ownerText(written.split('\n')[0], room - textWidth(prefix))[0]
  return [first, ...ownerText(written.slice(first.length).trimStart(), room)]
}

/** Keep the explanation with the last words of the heading, including when the still hides it. */
function reserveSuffix(lines: string[], prefix: string, room: number) {
  const last = lines.at(-1)!
  const lead = lines.length === 1 ? prefix : ''
  if (textWidth(lead + last + notTaken) <= room) return
  const available = room - textWidth(notTaken) - 2
  const first = ownerText(last, Math.max(24, available - textWidth(lead)))[0]
  lines.splice(-1, 1, first, ...ownerText(last.slice(first.length).trimStart(), available))
}

function blockRows(rows: Rows, block: Block, level: number) {
  const { left, right } = blockSpan(rows, block, level)
  const w = right - left
  for (const [i, branch] of block.branches.entries()) {
    const y = rows.y + (i ? 14 : 22)
    const prefix = branchWords(block.kind, i, block.branches.length, branch.text)
    const room = rows.columns.names ? Math.min(w, phoneWidth) : w
    const available = room - 2 * framePad
    const lines = headingLines(branch.text, prefix, available)
    if (branch.taken === false && lines.length) reserveSuffix(lines, prefix, available)
    const heading = { x: left + framePad, y: y + 21, lines }
    const frame = { id: branch.key, x: left, y, w, h: 0, level, heading }
    rows.sequence.frames.push(frame)
    rows.y = y + 28 + messageLine * Math.max(0, lines.length - 1)
    walk(rows, branch.items, level + 1)
    frame.h = rows.y + 20 - y
    rows.y += 26
  }
}

function groundRows(rows: Rows, item: Extract<SequenceItem, { type: 'ground' }>, level: number) {
  const { left, right } = bounds(rows.columns, level)
  const ground = { id: item.key, x: left, y: rows.y + 12, w: right - left, h: 0 }
  rows.sequence.grounds.push(ground)
  rows.y += 14
  walk(rows, item.items, level)
  rows.y += 14
  ground.h = rows.y - ground.y
}

function placeNote(rows: Rows, note: Note, level: number) {
  const { left: x, right } = noteSpan(note, rows.columns, level)
  const w = right - x
  const lines = ownerText(note.text, w - notePad)
  const h = 16 + 18 * lines.length
  rows.sequence.notes.push({ id: note.key, x, y: rows.y + noteGap, w, h, lines })
  rows.y += noteGap + h - 8
}

function busy(rows: Rows, item: Busy, followsMessage: boolean) {
  const stack = rows.active.get(item.part) ?? []
  if (item.on) {
    const x = rows.columns.x.get(item.part)! - 4 + stack.length * 4
    const start = followsMessage ? rows.routes.at(-1)!.points.at(-1)!.y : rows.y
    const line = rows.sequence.lines.find((line) => line.part === item.part)!
    const bar = { id: item.key, x, y: Math.max(start, line.top), w: 8, h: 0 }
    rows.sequence.bars.push(bar)
    stack.push(bar)
    rows.active.set(item.part, stack)
    return
  }
  const bar = stack.pop()
  if (!bar) throw new LayoutError('There is no open bar to close.', 'Activate the participant first.')
  rows.y += 8
  bar.h = rows.y - bar.y
}

/** Places nested rows, keeping grounds at the same block depth as their surroundings. */
function walk(rows: Rows, items: SequenceItem[], level: number) {
  for (const [i, item] of items.entries()) {
    switch (item.type) {
      case 'block':
        blockRows(rows, item, level)
        break
      case 'ground':
        groundRows(rows, item, level)
        break
      case 'state':
        placeState(rows, item, bounds(rows.columns, level), items[i - 1]?.type === 'state')
        break
      case 'note':
        placeNote(rows, item, level)
        break
      case 'busy':
        busy(rows, item, items[i - 1]?.type === 'message')
        break
      case 'create':
        rows.created = item.part
        break
      case 'end':
        // The final message carries the cross, even when the author wrote more after destroy.
        break
      case 'message':
        rows.y += (rows.columns.names ? 46 : 50) - (level && !i ? 6 : 0)
        rows.place(rows, rows.messages.get(item.key)!, level, items[i + 1])
        rows.created = undefined
        break
      default:
        throw new LayoutError('Relay cannot place this sequence item.', 'Use a message, note or block.')
    }
  }
}

/**
 * Places all the rows and extends open bars to the foot of their participant's line.
 *
 * @throws {LayoutError} When an item is unsupported, a bar is unmatched or text does not fit.
 */
export function placeRows(rows: Rows, items: SequenceItem[]): number {
  walk(rows, items, 0)
  const end = rows.y + 26
  for (const line of rows.sequence.lines) {
    if (!line.ended) line.bottom = end
    for (const bar of rows.active.get(line.part) ?? []) bar.h = line.bottom - bar.y
  }
  return end
}
