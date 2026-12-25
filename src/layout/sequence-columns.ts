/** Finds the columns of a sequence: how wide its names are and how far apart its lifelines stand. */
import { heading, insideText } from '../contract.js'
import type { Box, Edge, Part, SequenceGeometry, View } from '../contract.js'
import { statusLine } from '../outline.js'
import { measure, minimumWidth, textWidth } from './measure.mjs'
import { footerWidth, ownerText, sheetsOf, wordWidth } from './type.mjs'

/** A message with the number written before its text, if it has one. */
export interface Message {
  edge: Edge
  number?: string
}

/** The names of a sequence and where their lines run. */
export interface Columns {
  boxes: Box[]
  /** The middle of each participant, by its ID. */
  x: Map<string, number>
  width: number
  /** The lower edge of the lowest name. */
  bottom: number
  /** Left out on a wide drawing. */
  names?: SequenceGeometry['names']
}

/** Where the text beside a loop starts, from the lifeline: the loop is 30 wide and the text 8 further. */
export const besideLoop = 38
/** The least space between the text of a message and the lines or edges at its sides. */
export const textMargin = 8
/** The width a phone's drawing has, and the most of a scrolling one that shows at once. */
export const phoneWidth = 328

/** The most lines Relay makes of one line of a message on a wide drawing, as for the text of a link. */
const mostLines = 5
/** A longer word than this can split, so that one address doesn't push a drawing out of its column. */
const longestWord = 120
const nameSpace = 16
const widestName = 160
const usualGap = 248
const leastMargin = 14
const usualMargin = 32
const wideTop = 14
const phoneTop = 2
/** A name can come this much closer to the right edge of its part than a flowchart lets it. */
const nameSlack = 10

const sum = (sizes: number[]) => sizes.reduce((total, size) => total + size, 0)
/** The pieces of a text that wrapping keeps whole while they fit. */
const wordsOf = (label: string) => label.split(/(?<=[-_./])|[ \n]/u)
const prefixOf = (number?: string) => (number ? number + '  ' : '')

/** The width of a message's lines, with the number in front of the first. */
export function messageWidth(lines: string[], number?: string): number {
  return textWidth(prefixOf(number) + lines.join('\n'))
}

/**
 * Splits the text of a message into lines that fit the room, always at the breaks its author wrote.
 *
 * @throws {LayoutError} When the room is narrower than a character.
 */
export function wrapMessage({ edge, number }: Message, room: number): string[] {
  const written = edge.label.split('\n')
  if (messageWidth(written, number) <= room) return written
  // `textWidth` rounds up twice, so it can say 2 px more than the wrapping counted.
  return ownerText(edge.label, room - 2 - (number ? textWidth(prefixOf(number)) : 0))
}

/**
 * The narrowest room that splits no ordinary word and adds at most four breaks to the ones the author wrote,
 * to the nearest 8 px.
 */
function leastRoom(message: Message): number {
  const { edge, number } = message
  const written = edge.label.split('\n')
  const full = messageWidth(written, number)
  const longest = Math.max(...wordsOf(edge.label).map((word) => textWidth(word)))
  const word = Math.min(longestWord, longest) + 2 + textWidth(prefixOf(number))
  let room = Math.max(word, Math.ceil(full / mostLines))
  while (room < full && wrapMessage(message, room).length >= written.length + mostLines) room += 8
  return Math.min(room, full)
}

/** The columns a message crosses, and the space it takes there on one line and wrapped. */
interface Span {
  from: number
  to: number
  full: number
  least: number
}

/** A loop takes the space on the right of its line. After the last line that is the edge of the drawing. */
function spansOf(view: View, messages: Message[]): Span[] {
  const column = new Map(view.nodes.map(({ id }, i) => [id, i]))
  return messages
    .map((message) => {
      const [a, b] = [column.get(message.edge.from)!, column.get(message.edge.to)!]
      const beside = textMargin + (a === b ? besideLoop : textMargin)
      return {
        from: Math.min(a, b),
        to: a === b ? a + 1 : Math.max(a, b),
        full: beside + messageWidth(message.edge.label.split('\n'), message.number),
        least: beside + leastRoom(message),
      }
    })
    .toSorted((a, b) => a.to - b.to || b.from - a.from)
}

/**
 * Widens gaps from left to right until every message fits. A longer one shares its need over all it spans.
 *
 * @param cap - The most a message may ask of each gap before its text wraps.
 */
function spread(spans: Span[], floors: number[], cap: number): number[] {
  const gaps = [...floors]
  for (const { from, to, full, least } of spans) {
    const crossed = to - from
    const missing = Math.min(full, Math.max(least, cap * crossed)) - sum(gaps.slice(from, to))
    for (let i = 0; i < crossed && missing > 0; i++)
      gaps[from + i] += Math.floor(missing / crossed) + (i < missing % crossed ? 1 : 0)
  }
  return gaps
}

/** The widest names that leave every column room. One stays wider than the rest when a word of it would split. */
function nameWidths({ nodes }: View, spans: Span[], width: number): number[] {
  // Even widths keep the middle of a name on a whole pixel.
  const word = (node: Part) => 2 * Math.ceil((Math.max(wordWidth(node), footerWidth(node)) - nameSlack) / 2)
  const narrowest = nodes.map((node) => Math.min(widestName, Math.max(node.status ? 120 : minimumWidth, word(node))))
  const loop = Math.max(0, ...spans.filter(({ to }) => to === nodes.length).map(({ full }) => full))
  const widthsAt = (w: number) => narrowest.map((least) => Math.max(least, w))
  function needed(widths: number[]) {
    const last = widths.at(-1)!
    const end = Math.max(last / 2 + leastMargin, Math.min(loop, last + nameSpace))
    return leastMargin + sum(widths) - last / 2 + nameSpace * (nodes.length - 1) + end
  }
  let w = widestName
  while (w > minimumWidth && needed(widthsAt(w)) > width) w -= 2
  return widthsAt(w)
}

/** The largest share of a gap a message can ask for with the drawing still inside its column. */
function capFor(spans: Span[], floors: number[], room: number): number {
  const fits = (cap: number) => sum(spread(spans, floors, cap)) <= room
  if (fits(Infinity)) return Infinity
  let low = Math.min(...floors)
  let high = Math.max(low, room)
  while (low < high) {
    const middle = Math.ceil((low + high) / 2)
    if (fits(middle)) low = middle
    else high = middle - 1
  }
  return low
}

/**
 * Spaces the columns of an article. The outer margins give way first, then the gaps. Names get smaller only
 * when there are too many for the column, and text wraps before it pushes the drawing out.
 *
 * @throws {LayoutError} When a name can't be wrapped into its part.
 */
export function wideColumns(view: View, messages: Message[], width: number): Columns {
  const spans = spansOf(view, messages)
  const widths = nameWidths(view, spans, width)
  const last = widths.length - 1
  const [left, right] = [widths[0] / 2, widths[last] / 2]
  // The last gap runs from the last line to the right edge.
  const floors = widths.map((w, i) => (i < last ? (w + widths[i + 1]) / 2 + nameSpace : right + leastMargin))
  const usual = floors.map((floor, i) => (i < last ? usualGap : floor))
  const room = width - leastMargin - left
  const cap = capFor(spans, floors, room)
  const least = spread(spans, floors, cap)
  const growth = spread(spans, usual, cap).map((gap, i) => Math.max(0, gap - least[i]))
  const share = Math.min(1, Math.max(0, room - sum(least)) / (sum(growth) || 1))
  const gaps = least.map((gap, i) => gap + Math.floor(growth[i] * share))
  const spare = share < 1 ? 0 : Math.floor((room - sum(gaps)) / 2)
  const margin = leastMargin + Math.min(usualMargin - leastMargin, Math.max(0, spare))
  gaps[last] = Math.max(gaps[last], right + margin)
  const centers = view.nodes.map((_, i) => margin + left + sum(gaps.slice(0, i)))
  const boxes = wideNames(view, centers, widths)
  return {
    boxes,
    x: new Map(view.nodes.map(({ id }, i) => [id, centers[i]])),
    width: centers[last] + gaps[last],
    bottom: wideTop + Math.max(...boxes.map((box) => box.h)),
  }
}

/** Draws names as ordinary parts, with room below the title for a state only on parts that report one. */
function wideNames({ nodes }: View, centers: number[], widths: number[]): Box[] {
  const byId = new Map(nodes.map((node) => [node.id, node]))
  // A flowchart makes a cylinder taller for its lid. In a row of names the text moves down instead.
  const measured = nodes.map((node, i) =>
    measure({
      ...node, status: false, shape: node.shape === 'cylinder' ? 'square' : node.shape,
    }, byId, widths[i] + nameSlack),
  )
  const base = Math.max(...measured.map((box) => box.h))
  return measured.map((box, i) => {
    const h = base + (nodes[i].status ? statusLine : 0)
    const down = Math.floor((base - box.h) / 2) + (nodes[i].shape === 'cylinder' ? 5 : 0)
    const detailY = box.details.length ? box.detailY + down : h
    const w = widths[i]
    return { ...box, x: centers[i] - w / 2, y: wideTop, w, h, titleY: box.titleY + down, detailY }
  })
}

/** The last line of a small name that opens something. */
const openLine = 18
/** On a phone, from the left and right of a name to its text. */
const smallMargin = 10
/** How wide a small name has to be to say what it opens on one line. */
function openWidth(node: Part): number {
  if (!node.inside) return 0
  return 2 * Math.ceil((textWidth(insideText(node.inside)) + smallMargin + sheetsOf(node)) / 2)
}

/** The columns of a phone by the number of participants. A color slips 5 px out on the right. */
function phonePlan(nodes: Part[]) {
  const openings = nodes.map(openWidth)
  const open = Math.max(...openings)
  const count = nodes.length
  if (count <= 2) {
    const w = Math.max(100, open)
    return { names: 'row', first: w / 2 + 3, step: w + 10, w } as const
  }
  // Three names say what they open in up to 90 px beside each other. A longer one needs two rows.
  if (count === 3 && open <= 100) return { names: 'row', first: 53, step: 110, w: 100 } as const
  if (count === 3) return { names: 'staggered', first: 62, step: 102, w: open } as const
  if (count === 4)
    return { names: 'staggered', first: open > 112 ? 60 : 58, step: 69, w: Math.max(112, open) } as const
  if (count === 5) {
    // Give a two-digit message count its own width. The other names can give up a few pixels.
    const widths = openings.map((need) => Math.max(open > 100 ? 96 : 100, need))
    const first = widths[0] / 2 + 3
    const step = Math.floor((phoneWidth - 5 - widths[4] / 2 - first) / 4)
    const fits = widths.every((w, i) => i < 2 || (w + widths[i - 2]) / 2 + 6 <= 2 * step)
    if (fits) return { names: 'staggered', first, step, w: widths } as const
  }
  // A drawing that scrolls anyway has room for a word like "Notifications".
  const w = Math.max(nodes.every((node) => smallName(node, 88).whole) ? 88 : 100, open)
  return { names: 'scroll', first: w / 2 + 8, step: w + 16, w } as const
}

/**
 * Spaces the columns of a phone, where the text of a message has a line of its own and needs no gap.
 *
 * @throws {LayoutError} When a name can't be wrapped into its part.
 */
export function phoneColumns({ nodes }: View): Columns {
  const { names, first, step, w } = phonePlan(nodes)
  const widths = Array.isArray(w) ? w : nodes.map(() => w)
  const measured = nodes.map((node, i) => smallName(node, widths[i]))
  const h = Math.max(...measured.map((name) => name.h))
  const lower = names === 'staggered' ? h + 12 : 0
  const boxes = nodes.map(({ id }, i): Box => {
    const { lines, above, lid, foot } = measured[i]
    return {
      id,
      x: first + step * i - widths[i] / 2,
      y: phoneTop + (i % 2) * lower,
      w: widths[i],
      h,
      titleY: lid / 2 + (above ? 36 : (h - foot) / 2 + 5 - 8 * (lines.length - 1)),
      lines,
      subtitle: [],
      detailY: h,
      details: [],
      rows: [],
    }
  })
  return {
    names,
    boxes,
    x: new Map(nodes.map(({ id }, i) => [id, first + step * i])),
    width: names === 'scroll' ? step * nodes.length : phoneWidth,
    bottom: phoneTop + lower + h,
  }
}

/** Wraps a name at 13 px. Its icon goes above when a word has no room beside it. */
function smallName(node: Part, w: number) {
  const sheets = sheetsOf(node)
  // The top of the part that text stays out of: the lid of a cylinder, or the sheets behind a stack.
  const lid = node.shape === 'cylinder' ? 8 : sheets
  const icon = node.kind !== 'service'
  const room = w - 10 - sheets
  const whole = (space: number) => wordsOf(node.label).every((word) => ownerText(word, space).length < 2)
  const above = icon && !whole(room - 18)
  let space = icon && !above ? room - 18 : room
  // Text is measured for the widest system font. Being 7 px over in that one beats splitting a word in all.
  if (!whole(space) && whole(space + 7)) space += 7
  const lines = ownerText(node.label, space)
  const foot = node.inside ? openLine : 0
  const h = Math.max(46, lid + (above ? 30 : 14) + 16 * lines.length) + foot
  return { lines, above, lid, foot, whole: whole(space), h }
}

/**
 * Frames just the names in each box. The legend has the boxes of staggered names, and any box whose
 * own name is wider than its frame.
 */
export function nameGroups({ groups }: View, columns: Columns) {
  const { boxes, names, width } = columns
  const staggered = names === 'staggered'
  if (groups.length && !staggered) {
    const drop = (names ? 36 : 40) - boxes[0].y
    for (const box of boxes) box.y += drop
    columns.bottom += drop
  }
  return groups.map((group) => {
    const { id, nodes, label } = group
    const members = boxes.filter((box) => nodes.includes(box.id))
    const first = members[0]
    const last = members.at(-1)!
    const before = boxes[boxes.indexOf(first) - 1]
    const after = boxes[boxes.indexOf(last) + 1]
    // Share a narrow gap with the next frame, leaving a pixel between them.
    const left = before && !staggered ? Math.ceil((before.x + before.w + first.x) / 2) + 1 : 0
    const right = after && !staggered ? Math.floor((last.x + last.w + after.x) / 2) : width
    const x = Math.max(left, first.x - 8)
    const w = Math.min(right, last.x + last.w + 14) - x
    const y = staggered ? 0 : 12
    const h = staggered ? columns.bottom : Math.max(...members.map((box) => box.h)) + 44
    const full = label ? textWidth(heading(group)) : 0
    const headingWidth = Math.min(w - 24, full)
    const listed = !staggered && full > headingWidth
    return { id, x, y, w, h, headingX: x + 14, headingY: y + 5, headingWidth, ...(listed && { listed }) }
  })
}
