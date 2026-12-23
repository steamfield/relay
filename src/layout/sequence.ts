/** Places a sequence diagram by arithmetic: a column for each participant and a row for each message. */
import type { Geometry, Point, Route, SequenceGeometry, View } from '../contract.js'
import { messageLine } from '../outline.js'
import { farWords } from '../sequence-words.js'
import { LayoutError } from './error.js'
import type { Fit } from './fit.js'
import {
  besideLoop,
  messageWidth,
  phoneColumns,
  phoneWidth,
  textMargin,
  wideColumns,
  wrapMessage,
  type Columns,
  type Message,
} from './sequence-columns.js'
import { ownerText } from './type.mjs'

/** A column narrower than this is composed like a phone. */
const narrowestArticle = 500
/** A taller drawing shows its names again at the bottom. */
const tallest = 640
/** How far a lifeline runs on after the last row. */
const tail = 26
const loop = { width: 30, height: 22 }
/** From the last baseline of a message down to its line. */
const textRise = 10
/** From the left end of a line to text that starts there. */
const textInset = 10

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
 * @throws {LayoutError} When a name or a message can't be wrapped into its column.
 */
export function layoutSequence(view: View, width: number): { geometry: Geometry; fit: Fit } {
  const messages = messagesOf(view)
  const phone = width < narrowestArticle
  const columns = phone ? phoneColumns(view) : wideColumns(view, messages, width)
  const pitch = phone ? 46 : 50
  const routes: Route[] = []
  const far: Far[] = []
  let y = columns.bottom + (phone ? 12 : 8)
  for (const message of messages) {
    const placed = placeMessage(view, message, y + pitch, columns)
    routes.push(placed.route)
    if (placed.far) far.push(placed.far)
    y = placed.bottom
  }
  const geometry = drawingOf(columns, routes, far, y + tail)
  const fit: Fit = geometry.width > width ? { kind: 'wide', width: geometry.width } : { kind: 'fits' }
  return { geometry, fit }
}

/** Pairs each message with its number, in source order. */
function messagesOf(view: View): Message[] {
  const edges = new Map(view.edges.map((edge) => [edge.id, edge]))
  return view.sequence!.items.map((item) => {
    if (item.type !== 'message')
      throw new LayoutError('Relay can only place messages in a sequence.', 'Take out what is not a message.')
    return { edge: edges.get(item.key)!, number: item.number }
  })
}

function drawingOf(columns: Columns, routes: Route[], far: Far[], end: number): Geometry {
  const { boxes, x, width, bottom, names } = columns
  const repeats = end > tallest
  return {
    width,
    height: repeats ? end + bottom - boxes[0].y + 8 : end,
    solves: 0,
    boxes,
    groups: [],
    routes,
    sequence: {
      ...(names && { names }),
      ...(repeats && { repeat: end }),
      ...(far.length && { far }),
      lines: boxes.map((box) => ({ part: box.id, x: x.get(box.id)!, top: box.y + box.h, bottom: end })),
      frames: [],
      grounds: [],
      notes: [],
      bars: [],
      states: [],
      rows: [],
    },
  }
}

/** @param y - Where the line goes when its text is one line. */
function placeMessage(view: View, message: Message, y: number, columns: Columns): Placed {
  const from = columns.x.get(message.edge.from)!
  const to = columns.x.get(message.edge.to)!
  if (from !== to) return placeArrow(view, message, y, columns, from, to)
  if (!columns.names) return placeLoop(message, y, from, roomBesideLoop(columns, from))
  const beside = Math.min(columns.width - from, phoneWidth) - besideLoop - textMargin
  const { edge, number } = message
  if (messageWidth(edge.label.split('\n'), number) <= beside) return placeLoop(message, y, from, beside)
  return placeLoopUnderText(message, y, columns, from)
}

function placeArrow(
  view: View,
  message: Message,
  y: number,
  columns: Columns,
  from: number,
  to: number,
): Placed {
  const [left, right] = [Math.min(from, to), Math.max(from, to)]
  const scrolls = columns.names === 'scroll' && crosses(columns, left, right) > 1
  const text = columns.names ? phoneText(message, columns, left, right, scrolls) : gapText(message, left, right)
  const line = y + messageLine * (text.lines.length - 1)
  const far = scrolls ? farEnd(view, message, columns, left, line) : undefined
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
function farEnd(view: View, { edge }: Message, { width }: Columns, left: number, line: number): Far {
  const x = left + textInset
  return { key: edge.id, x, y: line + 18, lines: ownerText(farWords(view, edge), roomFrom(x, width)) }
}

/** The room for text that starts at `x` and stays in view with the line it belongs to. */
function roomFrom(x: number, width: number) {
  return Math.min(phoneWidth - 2 * textMargin, width - textMargin - x)
}

function crosses({ x }: Columns, left: number, right: number) {
  return [...x.values()].filter((center) => center > left && center <= right).length
}

/** On a wide drawing the text stays between the two lines it joins. */
function gapText(message: Message, left: number, right: number) {
  return { x: Math.round((left + right) / 2), lines: wrapMessage(message, right - left - 2 * textMargin) }
}

/** On a phone the text can pass both ends of its line, and starts at the left one when the other is far. */
function phoneText(message: Message, { width }: Columns, left: number, right: number, far: boolean) {
  const start = left + textInset
  const lines = wrapMessage(message, far ? roomFrom(start, width) : phoneWidth - 2 * textMargin)
  const half = Math.ceil(messageWidth(lines, message.number) / 2)
  if (far) return { x: start + half, lines }
  const middle = Math.round((left + right) / 2)
  return { x: Math.max(textMargin + half, Math.min(width - textMargin - half, middle)), lines }
}

/** The room beside a loop, up to the next line or the edge of the drawing. */
function roomBesideLoop({ x, width }: Columns, from: number) {
  const next = Math.min(width, ...[...x.values()].filter((center) => center > from))
  return next - from - besideLoop - textMargin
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

/** Puts the text above its loop, as for any message, where a phone has no room beside it. */
function placeLoopUnderText(message: Message, y: number, columns: Columns, x: number): Placed {
  const text = phoneText(message, columns, x, x + loop.width, false)
  const top = y + messageLine * (text.lines.length - 1)
  const label = labelOf(message, text.x, y - textRise, text.lines)
  return { route: loopRoute(message, x, top, label), bottom: top + loop.height }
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
