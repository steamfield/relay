/** What is different in a phone's column of tables: their size, and the words at both ends of every link. */
import type { Part, Point, Route } from '../contract.js'
import type { Item } from './column-lanes.js'
import {
  aboveLine, arrowRoom, belowLine, linkText, textClear, wholeWords, wordInset, wordPitch, wordsAt, wordsOf,
} from './end-words.js'
import { wrapBeside } from './measure.mjs'
import type { GroupStyle } from './nesting.js'
import type { Area, MeasuredEdge, TextSize } from './own-group.js'
import { measureTable, tableWidth } from './rows.js'
import { textOf, type End, type Lane, type Row, type Spacing } from './strip-rows.js'

/** Around the column, when there are no groups. */
const edge = 4
/** From the left of a table to a link that runs down to the next one. */
const directAt = 86
/** Between two tables, with a link and without. */
const [linkedGap, plainGap, bareGap] = [88, 80, 40]
/** From a table down to the text on that link. */
const textDrop = 48
/** How wide text on a link down can be, so that half of it fits at the left of the link. */
const directText = 140
/** Words at the end of a link down: how far they go into the group around a table, and past its heading. */
const [wordsUnder, wordsUnderHeading] = [27, 52]
/** The usual width of the text beside tables, which leaves room for four lanes on the narrowest phone. */
const usualText = 49
/** How wide that text can get for long words. The usual width comes next, when that's too wide for the page. */
export const tableTextWidths = [96, usualText]
/** What a mark takes above and below its link. */
const besideMark = 8
/** What one line of text takes above its link, and below it. */
const [textAbove, textBelow] = [aboveLine + 12, belowLine + 4]
/** From the texts to the lanes. */
const beforeLanes = 5
/** From the last lane to the edge of the drawing. */
const laneMargin = 8
/** From a link that ends on a group to the corner of the group. */
const underCorner = 14

/** What is left beside tables of the usual width for text, next to one lane. Narrower ones leave it to the lanes. */
export const besideTables = (width: number, column: Area) =>
  width - column.x - tableWidth - wordInset - beforeLanes - laneMargin

/**
 * Places the column, and the links that run down through it. The text of such a link and the small end of a lollipop
 * are in the middle of the link, so wide ones move everything to the right.
 */
export function tableColumn(nodes: Part[], tables: number, down: MeasuredEdge[], least = edge) {
  const lollipops = nodes.filter(({ shape }) => shape === 'round').map((node) => measureTable(node, tableWidth).w)
  const widest = Math.max(0, ...lollipops, ...down.map((link) => textOf(link)?.w ?? 0))
  const left = least + Math.max(0, Math.ceil(widest / 2) - directAt)
  return { column: { x: left, y: 0, w: tables, h: 0 }, middle: left + directAt }
}

/** Gives the links that run down their text and words. */
export function wordDirect(down: MeasuredEdge[], goesUp: (edge: MeasuredEdge) => boolean): void {
  for (const link of down) {
    const { label } = link
    const width = wholeWords([link], directText, 2 * directAt)
    link.text = label && linkText(link, goesUp(link) ? 'up' : undefined, wrapBeside(label, width))
    link.words = wordsOf(link, width)
  }
}

/** How a lane reads. One that ends on the group around it is level, and any other goes from table to table. */
function laneReads({ edge, forward, own, start, end }: Lane): Route['reads'] {
  if (own) return edge.from === own ? 'left' : undefined
  return forward || start === end ? undefined : 'up'
}

/** Wraps a link's text, with its arrow inside the width too when no word has to break for that. */
function textBeside(edge: MeasuredEdge, reads: Route['reads'], width: number): TextSize {
  const text = linkText(edge, reads, wrapBeside(edge.label, width))
  if (text.w <= width) return text
  const narrower = wholeWords([{ ...edge, endWords: undefined }], width - arrowRoom, width)
  return linkText(edge, reads, wrapBeside(edge.label, narrower))
}

/**
 * Gives the links in lanes their text and words, narrow enough to stand beside the tables.
 *
 * @param room - How wide a word can be and still fit in the page. A word that fits never breaks.
 */
export function wordLanes(lanes: Lane[], widest: number, room: number, arrows: boolean): void {
  const edges = lanes.map(({ edge }) => edge)
  const width = arrows
    ? wholeWords(edges, Math.min(widest, wholeWords(edges, usualText, Infinity)), room)
    : wholeWords(edges, usualText, Math.max(room, widest))
  for (const lane of lanes) {
    const { edge } = lane
    if (arrows) lane.reads = laneReads(lane)
    edge.text = edge.label && textBeside(edge, lane.reads, width)
    edge.words = wordsOf(edge, width)
  }
}

const higher = (a?: TextSize, b?: TextSize) => (a && b ? (a.rise > b.rise ? a : b) : (a ?? b))

/** Finds what the texts at one end need. The words are outside the bend of the lane, and the text of the link in it. */
function roomAt({ lane, side, up, text }: End, w: number) {
  const { from, to } = lane.edge.words ?? {}
  // The words at both ends of a level link stand above it.
  const words = lane.own ? higher(from, to) : lane.edge.words?.[side]
  const [above, below] = up ? [text, words] : [words, text]
  return {
    above: above ? textAbove + above.rise : besideMark,
    below: below ? textBelow + below.rise : besideMark,
    w,
  }
}

/** How far from a table its lanes start, or the group that its link ends on. */
function reachOf({ lane: { edge, own } }: End, widest: number) {
  if (!own) return wordInset + widest + beforeLanes
  const { from, to } = edge.words ?? {}
  const level = (from?.w ?? 0) + (to?.w ?? 0) + 4 * wordInset
  return Math.max(level, (textOf(edge)?.w ?? 0) + 2 * wordInset, wordInset + widest + beforeLanes)
}

/** Spaces the ends at one place, from the first one down. */
function spaceEnds(ends: End[]) {
  const widths = ends.flatMap(({ lane: { edge } }) => [edge.text || undefined, edge.words?.from, edge.words?.to])
  const widest = Math.max(usualText, ...widths.map((size) => size?.w ?? 0))
  let last = 0
  for (const [i, end] of ends.entries()) {
    end.room = roomAt(end, reachOf(end, widest))
    const before = ends[i - 1]?.room
    if (before) last += Math.max(wordPitch, before.below + end.room.above + textClear)
    end.offset = last
  }
  return { last, above: ends[0]?.room?.above ?? 0, below: ends.at(-1)?.room?.below ?? 0 }
}

/** Measures a table or the edge of a group, as high as the links at its right need with their words. */
export function tableRowAt(item: Item, tables: number, ends: End[], style: GroupStyle, isPassed: boolean): Row {
  const { last, above, below } = spaceEnds(ends)
  if (item.type !== 'part') {
    const top = Math.max(underCorner, above)
    for (const end of ends) end.offset += top
    const usual = item.type === 'open' ? style.top : style.side
    const least = isPassed ? Math.max(usual, item.type === 'open' ? wordsUnderHeading : wordsUnder) : usual
    return { item, ends, above: 0, below: ends.length ? Math.max(least, top + last + below) : least }
  }
  const box = measureTable(item.node, tables)
  if (item.node.shape === 'round') {
    // A lollipop has one link. Its text can reach above or below the part.
    for (const end of ends) end.offset = box.h / 2
    return { item, ends, box, above: Math.max(0, above - box.h / 2), below: Math.max(0, below - box.h / 2) }
  }
  const h = Math.max(box.h, ends.length ? above + last + below : 0)
  const top = Math.min(Math.max(Math.round((h - last) / 2), above), h - below - last)
  for (const end of ends) end.offset += top
  return { item, ends, box: { ...box, h, detailY: h }, above: 0, below: 0 }
}

const isLollipop = (item: Item) => item.type === 'part' && item.node.shape === 'round'

/** Stands the tables at the left, with room between two of them for a link with its text and words. */
export function tableSpacing(x: number, goesUp: (edge: MeasuredEdge) => boolean, classes: boolean): Spacing {
  const riseOf = (size?: TextSize) => size?.rise ?? 0
  return {
    edge,
    leftOf: ({ item, box }) => isLollipop(item) && box!.w < tableWidth ? x + directAt - box!.w / 2 : x,
    gap(link) {
      if (!link) return bareGap
      const gap = classes && !link.endWords ? plainGap : linkedGap
      return gap + riseOf(textOf(link)) + riseOf(link.words?.from) + riseOf(link.words?.to)
    },
    drop: (link) => textDrop + riseOf(goesUp(link) ? link.words?.to : link.words?.from),
  }
}

/** Says which way to read a link's text, when it has any. */
export const tableReads = (link: MeasuredEdge, reads: Route['reads'] | false): Pick<Route, 'reads'> =>
  (link.label && reads ? { reads } : {})

/** Places the words at both ends of a link. */
export function directEnds({ words }: MeasuredEdge, points: Point[], isBelow = { from: false, to: false }): Pick<Route, 'ends'> {
  const { from, to } = words ?? {}
  if (!from && !to) return {}
  return {
    ends: {
      ...(from && { from: wordsAt(points[0], points[1], from, isBelow.from) }),
      ...(to && { to: wordsAt(points.at(-1)!, points.at(-2)!, to, isBelow.to) }),
    },
  }
}

/** Places the text and the words of a lane. `goesUpAt` tells whether it goes up from one of its ends. */
export function laneTexts(lane: Lane, points: Point[], goesUpAt: (side: 'from' | 'to') => boolean) {
  const { edge, own, textAt } = lane
  const side = textAt === 'to' ? 'to' : 'from'
  // The end on a group around the table has no lane, and its words stand above the link like those at the table.
  const isBelow = (at: 'from' | 'to') => edge[at] !== own && goesUpAt(at)
  const ends = directEnds(edge, points, { from: isBelow('from'), to: isBelow('to') })
  const text = textOf(edge)
  const { x, y } = side === 'from' ? points[0] : points.at(-1)!
  const label = text && {
    x: x + wordInset + text.w / 2,
    y: isBelow(side) ? y - aboveLine - text.rise : y + belowLine,
  }
  return { ...ends, ...tableReads(edge, lane.reads), ...(label && { label }) }
}
