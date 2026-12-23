/** Places a sequence diagram by arithmetic: a column for each participant and a row for each message. */
import type { Geometry, Point, Rect, Route, SequenceGeometry, SequenceItem, View } from '../contract.js'
import { messageLine } from '../outline.js'
import { endWords, farWords } from '../sequence-words.js'
import type { Fit } from './fit.js'
import { textWidth } from './measure.mjs'
import { inOrder, placeRows, reserveMargins, type Rows } from './sequence-blocks.js'
import {
  besideLoop,
  messageWidth,
  nameGroups,
  phoneColumns,
  phoneWidth,
  textMargin,
  wideColumns,
  wrapMessage,
  type Columns,
  type Message,
} from './sequence-columns.js'
import { stepRows } from './sequence-states.js'
import { ownerText } from './type.mjs'

/** A column narrower than this is composed like a phone. */
const narrowestArticle = 500
/** A taller drawing shows its names again at the bottom. */
const tallest = 640
const loop = { width: 30, height: 22 }
/** From the last baseline of a message down to its line. */
const textRise = 10
/** From the left end of a line to text that starts there. */
const textInset = 10
/** From the middle of a cross to its words. */
const textAfterCross = 14
/** A message that ends on a bar stops this close to the middle of its line. */
const barRoom = 16
/** From the lower edge of a name down to a cross that would otherwise be on it. */
const underName = 12

type Far = NonNullable<SequenceGeometry['far']>[number]

/** A message in its row, and where the next row starts. */
interface Placed {
  route: Route
  far?: Far
  bottom: number
}

/**
 * Lays out a sequence at one column width. The same view and width always give the same whole pixels.
 *
 * @throws {LayoutError} When an item cannot be placed or its text cannot fit.
 */
export function layoutSequence(view: View, width: number): { geometry: Geometry; fit: Fit } {
  const items = inOrder(view.sequence!.items)
  const { messages, lastMessage } = messagesOf(view, items)
  const phone = width < narrowestArticle
  const columns = phone ? phoneColumns(view) : wideColumns(view, [...messages.values()], width)
  reserveMargins(view, items, columns, width)
  const groups = nameGroups(view, columns)
  const { names, bottom, boxes, x } = columns
  const repeatHeight = bottom - boxes[0].y + 8
  const routes: Route[] = []
  const sequence: SequenceGeometry = {
    ...(names && { names }),
    lines: boxes.map((box) => ({ part: box.id, x: x.get(box.id)!, top: box.y + box.h, bottom: 0 })),
    frames: [], grounds: [], notes: [], bars: [], states: [], rows: [],
  }
  const end = placeRows({
    view, columns, messages, sequence, routes, lastMessage, active: new Map(),
    y: bottom + (groups.length && names !== 'staggered' ? 28 : phone ? 12 : 8),
    place: (rows, message, level, next) => placeMessage(view, rows, message, level, next),
  }, view.sequence!.items)
  if (end > tallest) sequence.repeat = end
  const height = sequence.repeat ? end + repeatHeight : end
  const geometry = { width: columns.width, height, solves: 0, boxes, groups, routes, sequence }
  if (phone && view.story) sequence.rows = stepRows(view, geometry, bottom)
  const fit: Fit = geometry.width > width ? { kind: 'wide', width: geometry.width } : { kind: 'fits' }
  return { geometry, fit }
}

/** Ends belong to the last exchange that uses the participant, including messages after destroy. */
function messagesOf(view: View, items: SequenceItem[]) {
  const edges = new Map(view.edges.map((edge) => [edge.id, edge]))
  const messages = new Map<string, Message>()
  const lastMessage = new Map<string, string>()
  for (const item of items) {
    if (item.type === 'end') lastMessage.set(item.part, '')
    if (item.type !== 'message') continue
    const edge = edges.get(item.key)!
    messages.set(item.key, { edge, number: item.number })
    for (const part of [edge.from, edge.to]) if (lastMessage.has(part)) lastMessage.set(part, item.key)
  }
  return { messages, lastMessage }
}

/** A bar starts at the message just before its opening item. */
function terminal(rows: Rows, part: string, way: number, next?: SequenceItem) {
  const bar = rows.active.get(part)?.at(-1)
  const x = rows.columns.x.get(part)!
  if (next?.type === 'busy' && next.on && next.part === part) return (bar ? bar.x + 8 : x) + way * 4
  return bar ? bar.x + (way > 0 ? bar.w : 0) : x
}

function placeMessage(view: View, rows: Rows, message: Message, level: number, next?: SequenceItem) {
  const { columns, sequence } = rows
  const { edge } = message
  const way = Math.sign(columns.x.get(edge.to)! - columns.x.get(edge.from)!)
  const from = terminal(rows, edge.from, way || 1)
  const made = columns.boxes.find((box) => box.id === rows.created)
  const frame = level ? sequence.frames.findLast((frame) => frame.level === level - 1) : undefined
  if (made && frame) made.x = Math.max(frame.x, Math.min(made.x, frame.x + frame.w - made.w))
  let to = terminal(rows, edge.to, -way, next)
  if (made) to = columns.names ? columns.x.get(made.id)! : made.x + (way > 0 ? 0 : made.w)
  const margin = textMargin + (columns.names ? level * 6 : 0)
  // The usual pitch leaves 30 px above the arrow for the top half of a new name.
  const y = made && !columns.names ? rows.y + Math.max(0, Math.ceil(made.h / 2) - 30) : rows.y
  const placed = way
    ? placeArrow(view, message, y, columns, from, to, margin)
    : selfMessage(message, y, columns, from, frame)
  rows.routes.push(placed.route)
  if (placed.far) (sequence.far ??= []).push(placed.far)
  rows.y = placed.bottom
  const line = placed.route.points.at(-1)!.y
  if (made) {
    made.y = columns.names ? line + 9 : line - Math.floor(made.h / 2)
    const lifeline = sequence.lines.find((line) => line.part === made.id)!
    lifeline.top = columns.names ? line : made.y + made.h
    rows.y = Math.max(rows.y, made.y + made.h - 6)
  }
  let below = placed.far ? placed.far.y + messageLine * (placed.far.lines.length - 1) : 0
  for (const [part, key] of rows.lastMessage)
    if (key === edge.id) below = endLine(view, rows, part, placed.route, below, margin)
}

/**
 * Puts a cross on a line that ends, and its words beside it. They go under the message when its line runs on
 * that side, or when a word would split there.
 *
 * @param below - The lowest baseline that text under this message has so far.
 * @returns The same after these words.
 */
function endLine(view: View, rows: Rows, part: string, { points }: Route, below: number, margin: number) {
  const line = rows.sequence.lines.find((line) => line.part === part)!
  const name = rows.columns.boxes.find((box) => box.id === part)!
  const y = points.at(-1)!.y
  const words = endWords(view.nodes.find((node) => node.id === part)!.label)
  const full = textWidth(words)
  const right = rows.columns.width - margin - line.x - textAfterCross
  const left = line.x - textAfterCross - margin
  const taken = points.some((point) => point.x > line.x + barRoom)
  const wraps = Math.max(...words.split(/[ \n]/).map((word) => textWidth(word))) + 2 <= right
  const beside = !taken && (full <= right || (wraps && (!rows.columns.names || left <= right)))
  // A participant can end with the message that creates it, and then its name is in the way.
  line.bottom = name.y + name.h > y ? name.y + name.h + underName : y
  const room = Math.min(phoneWidth, beside ? right : Math.max(left, right))
  const lines = full <= room ? [words] : ownerText(words, room - 2)
  const x = beside || left <= right ? line.x + textAfterCross : line.x - textAfterCross - textWidth(lines.join('\n'))
  const baseline = beside ? line.bottom + 4 : Math.max(line.bottom + 18, below + messageLine)
  line.ended = { x, y: baseline, lines }
  const last = baseline + messageLine * (lines.length - 1)
  rows.y = Math.max(rows.y, last - 4)
  return beside ? below : last
}

function selfMessage(message: Message, y: number, columns: Columns, from: number, frame?: Rect): Placed {
  const right = frame ? frame.x + frame.w : columns.width
  const next = Math.min(right, ...[...columns.x.values()].filter((center) => center > from))
  const end = columns.names ? Math.min(right, from + phoneWidth) : next
  const beside = end - from - besideLoop - textMargin
  const { edge, number } = message
  if ((!columns.names && beside >= 24) || messageWidth(edge.label.split('\n'), number) <= beside)
    return placeLoop(message, y, from, beside)
  // In the last column the frame can leave room for just the turn of the loop.
  const left = (frame?.x ?? 0) + textMargin
  const { lines, x } = centeredText(message, from + loop.width / 2, left, right - textMargin)
  const top = y + messageLine * (lines.length - 1)
  const label = labelOf(message, x, y - textRise, lines)
  return { route: loopRoute(message, from, top, label), bottom: top + loop.height }
}

function placeArrow(
  view: View,
  message: Message,
  y: number,
  columns: Columns,
  from: number,
  to: number,
  margin: number,
): Placed {
  const [left, right] = [Math.min(from, to), Math.max(from, to)]
  const scrolls = columns.names === 'scroll' && crosses(columns, message) > 1
  const text = columns.names
    ? phoneText(message, columns, left, right, scrolls, margin)
    : gapText(message, left, right)
  const line = y + messageLine * (text.lines.length - 1)
  const far = scrolls ? farEnd(view, message, columns.width - margin, left, line) : undefined
  return {
    far,
    route: {
      key: message.edge.id,
      points: [
        { x: from, y: line },
        { x: to, y: line },
      ],
      label: labelOf(message, text.x, y - textRise, text.lines),
      distances: [0, right - left],
    },
    bottom: far ? far.y - 4 + messageLine * (far.lines.length - 1) : line,
  }
}

/** Names the other end under a line that may run out of sight. */
function farEnd(view: View, { edge }: Message, right: number, left: number, line: number): Far {
  const x = left + textInset
  return { key: edge.id, x, y: line + 18, lines: ownerText(farWords(view, edge), roomFrom(x, right)) }
}

/** The room for text that starts at `x` and stays in view with the line it belongs to. */
function roomFrom(x: number, right: number) {
  return Math.min(phoneWidth - 2 * textMargin, right - x)
}

function crosses({ x }: Columns, { edge }: Message) {
  const [left, right] = [x.get(edge.from)!, x.get(edge.to)!].sort((a, b) => a - b)
  return [...x.values()].filter((center) => center > left && center <= right).length
}

/** On a wide drawing the text stays between the two lines it joins. */
function gapText(message: Message, left: number, right: number) {
  return { x: Math.round((left + right) / 2), lines: wrapMessage(message, right - left - 2 * textMargin) }
}

/** On a phone the text can pass both ends of its line, and starts at the left one when the other is far. */
function phoneText(message: Message, columns: Columns, a: number, b: number, far: boolean, margin: number) {
  const right = columns.width - margin
  if (!far) return centeredText(message, Math.round((a + b) / 2), margin, right)
  const start = a + textInset
  const lines = wrapMessage(message, roomFrom(start, right))
  return { x: start + Math.ceil(messageWidth(lines, message.number) / 2), lines }
}

function centeredText(message: Message, middle: number, left: number, right: number) {
  const lines = wrapMessage(message, Math.min(phoneWidth - 2 * textMargin, right - left))
  const half = Math.ceil(messageWidth(lines, message.number) / 2)
  return { x: Math.max(left + half, Math.min(right - half, middle)), lines }
}

/** Puts the text on the right of its loop, both around the same middle. */
function placeLoop(message: Message, y: number, x: number, room: number): Placed {
  const lines = wrapMessage(message, room)
  const extra = (messageLine / 2) * (lines.length - 1)
  const top = y - 8 + extra
  const middle = x + besideLoop + Math.ceil(messageWidth(lines, message.number) / 2)
  return {
    route: loopRoute(message, x, top, labelOf(message, middle, y + 7, lines)),
    bottom: top + loop.height + extra,
  }
}

function loopRoute({ edge }: Message, x: number, top: number, label: Route['label']): Route {
  const [right, bottom] = [x + loop.width, top + loop.height]
  const points: Point[] = [
    { x, y: top },
    { x: right, y: top },
    { x: right, y: bottom },
    { x, y: bottom },
  ]
  const turn = loop.width + loop.height
  return { key: edge.id, points, label, distances: [0, loop.width, turn, turn + loop.width] }
}

function labelOf({ edge }: Message, x: number, y: number, lines: string[]): Route['label'] {
  if (!edge.label) return null
  return { x, y, ...(lines.length > 1 && { lines }) }
}
