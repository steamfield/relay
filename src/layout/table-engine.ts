/** Has the layout engine place tables, with room for the words at the ends of their links. */
import type { ElkLabel } from 'elkjs/lib/elk-api.js'
import type { Box, Geometry, View } from '../contract.js'
import { addWords, linkText, wordInset, wordPitch } from './end-words.js'
import { solve } from './engine.mjs'
import { LayoutError } from './error.js'
import { meetOutlines } from './marks.js'
import type { MeasuredEdge, MeasuredView } from './own-group.js'
import { addLabels, frame } from './link-texts.js'
import { ownGroup } from './nesting.js'
import { project } from './project.mjs'
import { measureTable, naturalTableWidth } from './rows.js'
import { ranksOf } from './three-columns.js'
import { addGroupLinks } from './table-group-links.js'
import type { StructurePolicy } from './tree.js'

type Direction = View['direction']
export const isAcross = (direction: Direction) => direction === 'LR' || direction === 'RL'

/** Between two ranks, beside the room for words. */
const rankGap = 27
/** What words above or below a table take, from its outline. */
const wordsHigh = 27
/** The longest mark at the end of a link. */
const reachOfMark = 23
/** From an upright link to its words, with a gap after them. */
const besideUpright = 20
/** From the end of a side to a link: past the words above it, and past the mark. */
const [aboveFirst, besideFirst] = [24, 14]
/** Around a drawing. */
const margin = 14

/** The room that a table keeps free around it. */
interface Room {
  left: number
  right: number
  top: number
  bottom: number
}

/** A table with the room around it. */
interface Roomy {
  box: Box
  room: Room
  /** Between two links on one side. */
  pitch: number
  /** The links from the table to a group around it, as a text for the engine to keep next to it. */
  beside?: ElkLabel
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
function withRoom(node: View['nodes'][number], view: MeasuredView, across: boolean): Roomy {
  const box = measureTable(node, naturalTableWidth(node))
  const { id } = node
  const toGroup = view.edges.filter((edge) => [edge.from, edge.to].includes(id) && ownGroup(view.groups, edge) !== undefined)
  const others = view.edges.filter((edge) => !toGroup.includes(edge))
  const [leaving, arriving] = [others.filter(({ from }) => from === id), others.filter(({ to }) => to === id)]
  const own = leaving.filter(({ to }) => to === id)
  const words = [...leaving.map((edge) => edge.words?.from), ...arriving.map((edge) => edge.words?.to)]
  const widest = Math.max(0, ...words.map((size) => size?.w ?? 0))
  const rise = Math.max(0, ...words.map((size) => size?.rise ?? 0))
  const besideLevel = 2 * wordInset + Math.max(widest, reachOfMark)
  if (across) {
    const most = Math.max(leaving.length + own.length, arriving.length)
    const h = Math.max(box.h, most > 1 || own.length ? 2 * aboveFirst + (wordPitch + rise) * (most - 1) : 0)
    const room = { left: besideLevel, right: besideLevel, top: 0, bottom: 0 }
    const beside = toGroup.length ? { text: 'links', width: box.w, height: roomToGroup(toGroup, false) } : undefined
    return { box: { ...box, h, detailY: h }, room, pitch: wordPitch + rise, beside }
  }
  const most = Math.max(leaving.length, arriving.length) - own.length
  const pitch = Math.max(wordPitch, besideUpright + widest + besideFirst / 2)
  const span = pitch * Math.max(0, most - 1)
  const w = Math.max(box.w, span + 2 * besideFirst)
  // The words at the last link reach past the table when it has several.
  const past = Math.max(0, Math.ceil(span / 2 + besideUpright + widest - w / 2))
  const atRight = 2 * own.length + toGroup.length
  const h = atRight ? Math.max(box.h, 2 * aboveFirst + pitch * (atRight - 1)) : box.h
  const right = Math.max(past, own.length ? besideLevel : 0)
  return {
    box: { ...box, w, h, detailY: h },
    room: { left: past, right, top: wordsHigh + rise, bottom: wordsHigh + rise },
    pitch,
    beside: toGroup.length ? { text: 'links', width: roomToGroup(toGroup, true), height: h } : undefined,
  }
}

const withoutText = ({ edges, ...view }: MeasuredView): MeasuredView => ({
  ...view,
  // The words of a link between a group and a table in it are in the group, and its own text between them.
  edges: edges.map(({ label, words, ...edge }) => {
    const w = (words?.from?.w ?? 0) + (words?.to?.w ?? 0) + 4 * wordInset
    return { ...edge, label: '', text: { w, rise: 0 } }
  }),
})

/**
 * Links that only tell the engine to put tables of a group under each other. Its own bound doesn't reach into groups.
 *
 * @param bound - The most tables of a group side by side.
 */
function stackedInGroups({ nodes, groups, edges }: MeasuredView, bound: number): MeasuredEdge[] {
  return groups.flatMap(({ id: group }) => {
    const own = nodes.filter((node) => node.group === group).map(({ id }) => id)
    const ranks = ranksOf(own, edges.filter(({ from, to }) => own.includes(from) && own.includes(to)))
    return own.flatMap((to) => {
      const beside = own.filter((id) => ranks.get(id) === ranks.get(to))
      const from = beside[beside.indexOf(to) - bound]
      return from ? [{ id: `${from} above ${to}`, from, to, label: '', style: 'solid', weight: 'normal', heavy: false }] : []
    })
  })
}

/** Tells the engine what is particular to tables. */
function policyFor(view: MeasuredView, direction: Direction, tables: Map<string, Roomy>): StructurePolicy {
  const groups = new Set(view.groups.map(({ id }) => id))
  return {
    direction,
    options: { 'elk.layered.cycleBreaking.strategy': 'MODEL_ORDER' },
    gap: rankGap,
    // A link from a table to itself leaves and enters on the right.
    tipOf: ({ from, to }) => {
      if (from !== to || groups.has(from)) return
      return direction === 'LR' ? 'ahead' : direction === 'RL' ? 'behind' : 'right'
    },
    isShared: () => false,
    partOptions: (id) => ({
      'elk.portAlignment.default': 'CENTER',
      'elk.spacing.individual': 'elk.spacing.portPort:' + tables.get(id)!.pitch,
      'elk.nodeLabels.placement': 'OUTSIDE ' + (isAcross(direction) ? 'V_BOTTOM H_CENTER' : 'H_RIGHT V_CENTER'),
    }),
    outsideLabel: (id) => tables.get(id)?.beside,
    noteRoom: () => ({ width: 0, height: 0 }),
    textSize(edge: MeasuredEdge, across) {
      const text = edge.label ? linkText(edge, 'up') : undefined
      const { from, to } = edge.words ?? {}
      const atGroups = [groups.has(edge.from) && from, groups.has(edge.to) && to].filter((size) => !!size)
      if (across) {
        const beside = atGroups.reduce((sum, { w }) => sum + w + 2 * wordInset, 0)
        return { width: (text?.w ?? 0) + 2 * wordInset + beside, height: 24 + (text?.rise ?? 0) }
      }
      const beside = atGroups.length ? Math.max(...atGroups.map(({ w }) => w)) + besideUpright : 0
      const high = atGroups.reduce((sum, { rise }) => sum + wordsHigh + rise, 0)
      // The text is on the link, so half of it is at each side.
      return {
        width: Math.max((text?.w ?? 0) + 2 * wordInset, 2 * beside),
        height: 22 + (text?.rise ?? 0) + high,
        layoutOptions: { 'elk.edgeLabels.inline': 'true' },
      }
    },
  }
}

/**
 * Draws tables one way. The result can be wider than the page.
 *
 * @param bound - The most tables side by side.
 * @throws {LayoutError} When some text has no clear space.
 */
export async function placeTables(
  view: MeasuredView,
  width: number,
  direction: Direction,
  bound?: number,
): Promise<Omit<Geometry, 'solves'>> {
  const across = isAcross(direction)
  // The drawing is read by the place of each link in the view, so nothing after them is drawn.
  const bounded = bound ? { ...view, edges: [...view.edges, ...stackedInGroups(view, bound)] } : view
  const tables = new Map(view.nodes.map((node) => [node.id, withRoom(node, bounded, across)]))
  const roomy = [...tables.values()].map(({ box, room }): Box =>
    ({ ...box, w: box.w + room.left + room.right, h: box.h + room.top + room.bottom }))
  const structure = policyFor(view, direction, tables)
  const engine = { compact: true, plain: true, gap: rankGap, tall: 0, layered: !!bound }
  const graph = await solve(bounded, roomy, { ...engine, across, bound, structure })
  const placed: Omit<Geometry, 'solves'> = project(withoutText(view), roomy, graph, width, undefined, true, undefined)
  const boxes = placed.boxes.map(({ id, x, y }): Box => {
    const { box, room } = tables.get(id)!
    return { ...box, x: x + room.left, y: y + room.top }
  })
  const geometry = { ...placed, boxes }
  meetOutlines(view, geometry, () => across, !across)
  addWords(view, geometry.routes)
  addGroupLinks(view, geometry)
  const [missing] = addLabels(view, geometry)
  if (missing)
    throw new LayoutError(`The label on ${missing.id} has no clear space.`, 'Shorten the label or widen the diagram.', {
      link: missing.id,
    })
  frame(view, geometry, margin)
  return geometry
}
