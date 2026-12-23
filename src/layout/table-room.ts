/** Sizes tables and groups for the engine, with room for the words at the ends of their links. */
import type { ElkLabel } from 'elkjs/lib/elk-api.js'
import type { Box, Part } from '../contract.js'
import { linkText, wordInset, wordPitch } from './end-words.js'
import { ownGroup } from './nesting.js'
import type { MeasuredEdge, MeasuredView } from './own-group.js'
import { measureTable, naturalTableWidth } from './rows.js'

/** What words above or below a table take, from its outline. */
export const wordsHigh = 27
/** The longest mark at the end of a link. */
const reachOfMark = 23
/** From an upright link to its words, with a gap after them. */
export const besideUpright = 20
/** From the end of a side to a link: past the words above it, and past the mark. */
const [aboveFirst, besideFirst] = [24, 14]

/** The room that a table keeps free around it. */
interface Room {
  left: number
  right: number
  top: number
  bottom: number
}

/** A table with the room around it. */
export interface Roomy {
  box: Box
  room: Room
  /** Between two links on one side. */
  pitch: number
  /** The links from the table to a group around it, as a text for the engine to keep next to it. */
  beside?: ElkLabel
}

/** Two upright links with words of this width at one side of a table or a group. */
const uprightPitch = (widest: number) => Math.max(wordPitch, besideUpright + widest + besideFirst / 2)

/** The links that end on a table or a group, and the size of the largest words there. */
function endsAt({ groups, edges }: MeasuredView, id: string) {
  const all = edges.filter(({ from, to }) => from === id || to === id)
  const toGroup = all.filter((edge) => ownGroup(groups, edge) !== undefined)
  const others = all.filter((edge) => !toGroup.includes(edge))
  const [leaving, arriving] = [others.filter(({ from }) => from === id), others.filter(({ to }) => to === id)]
  const words = [...leaving.map((edge) => edge.words?.from), ...arriving.map((edge) => edge.words?.to)]
  const widest = Math.max(0, ...words.map((size) => size?.w ?? 0))
  const rise = Math.max(0, ...words.map((size) => size?.rise ?? 0))
  return { leaving, arriving, toGroup, widest, rise }
}

/** What the links from a table to a group around it need between the two: beside it when they go across, and else under it. */
function roomToGroup(edges: MeasuredEdge[], across: boolean): number {
  return Math.max(0, ...edges.map((edge) => {
    const { from, to } = edge.words ?? {}
    const text = edge.label ? linkText(edge, 'left') : undefined
    if (across) return Math.max((from?.w ?? 0) + (to?.w ?? 0) + 2 * reachOfMark, text?.w ?? 0) + 2 * wordInset
    return (from?.rise ?? 0) + (to?.rise ?? 0) + 2 * wordsHigh + (text ? text.rise + aboveFirst + reachOfMark : 0)
  }))
}

/** Sizes a table for its links: on its left and right when the drawing goes across, and else above and below it. */
export function withRoom(node: Part, view: MeasuredView, across: boolean, isUnder: boolean): Roomy {
  const box = measureTable(node, naturalTableWidth(node))
  const { id } = node
  const { leaving, arriving, toGroup, widest, rise } = endsAt(view, id)
  const own = leaving.filter(({ to }) => to === id)
  const besideLevel = 2 * wordInset + Math.max(widest, reachOfMark)
  if (across) {
    const most = Math.max(leaving.length + own.length, arriving.length)
    const h = Math.max(box.h, most > 1 || own.length ? 2 * aboveFirst + (wordPitch + rise) * (most - 1) : 0)
    const room = { left: besideLevel, right: besideLevel, top: 0, bottom: 0 }
    const beside = toGroup.length ? { text: 'links', width: box.w, height: roomToGroup(toGroup, false) } : undefined
    return { box: { ...box, h, detailY: h }, room, pitch: wordPitch + rise, beside }
  }
  const most = Math.max(leaving.length, arriving.length) - own.length
  const pitch = uprightPitch(widest)
  const span = pitch * Math.max(0, most - 1)
  const w = Math.max(box.w, span + 2 * besideFirst)
  // The words at the last link reach past the table when it has several.
  const past = Math.max(0, Math.ceil(span / 2 + besideUpright + widest - w / 2))
  const atRight = 2 * own.length + (isUnder ? 0 : toGroup.length)
  const h = atRight ? Math.max(box.h, 2 * aboveFirst + pitch * (atRight - 1)) : box.h
  const right = Math.max(past, own.length ? besideLevel : 0)
  return {
    box: { ...box, w, h, detailY: h },
    room: { left: past, right, top: wordsHigh + rise, bottom: wordsHigh + rise },
    pitch,
    beside: !toGroup.length ? undefined : isUnder
      ? { text: 'links', width: w, height: roomToGroup(toGroup, false) }
      : { text: 'links', width: roomToGroup(toGroup, true), height: h },
  }
}

/** What the links that end on a group from outside need of it. */
interface GroupRoom {
  /** Between two of them. */
  pitch: number
  /** How far they go before they bend. */
  ahead: number
  /** How wide the group is at least when they're side by side. */
  width: number
}

/** Finds the room for the links that end on a group, and for their words. */
export function roomAtGroup(view: MeasuredView, id: string, across: boolean): GroupRoom {
  const { leaving, arriving, widest, rise } = endsAt(view, id)
  if (!leaving.length && !arriving.length) return { pitch: 0, ahead: 0, width: 0 }
  if (across) return { pitch: wordPitch + rise, ahead: 2 * wordInset + Math.max(widest, reachOfMark), width: 0 }
  const pitch = uprightPitch(widest)
  // The engine spreads them evenly over the side, with as much before the first and after the last.
  const most = Math.max(leaving.length, arriving.length)
  return { pitch, ahead: wordsHigh + besideFirst / 2 + rise, width: most > 1 ? pitch * (most + 1) : 0 }
}
