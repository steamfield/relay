/** Has the layout engine place tables, with room for the words at the ends of their links. */
import type { Box, Geometry, View } from '../contract.js'
import { groupsAround, partsWithin } from '../groups.js'
import { noteLabel, noteSide, placeAtState, type WidePlan } from './attached.js'
import { addWords, linkText, wordInset } from './end-words.js'
import { solve } from './engine.mjs'
import { inLinkOrder } from './link-order.js'
import { frame, requireLabels } from './link-texts.js'
import { meetOutlines } from './marks.js'
import type { MeasuredEdge, MeasuredView } from './own-group.js'
import type { Placer } from './placer.js'
import { project } from './project.mjs'
import { addGroupLinks } from './table-group-links.js'
import { besideUpright, roomAtGroup, withRoom, wordsHigh, type Roomy } from './table-room.js'
import { isSlow } from './size.js'
import { ranksOf } from './three-columns.js'
import { directionAt, type StructurePolicy } from './tree.js'

type Direction = View['direction']
export const isAcross = (direction: Direction) => direction === 'LR' || direction === 'RL'

/** Between two ranks, beside the room for words. */
const rankGap = 27
/** What the engine leaves between a table or a group and the first bend of a link. */
const usualAhead = 20
/** Around a drawing. */
const margin = 14

/** What changes between two drawings that go the same way. */
export interface Bounds {
  /** The most tables side by side. */
  bound?: number
  /** In a drawing that goes down, links to a group leave the bottom of a table instead of its right. */
  isUnder?: boolean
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
      if (!from) return []
      return [{ id: `${from} above ${to}`, from, to, label: '', style: 'solid', weight: 'normal', heavy: false }]
    })
  })
}

/**
 * Turns each link that leads back to an earlier table around. A relation reads both ways, and the engine would take
 * such a link all the way around the drawing.
 *
 * @returns The view for the engine, and the places of the links that were turned.
 */
function facingAhead(authored: MeasuredView, directionOf: (id: string) => Direction) {
  const { groups, edges } = authored
  // Up or to the left, what comes first in the source stands last. There a link keeps the way its author wrote it,
  // unless others go against it.
  const nodes = inLinkOrder(authored, (id) => ['BT', 'RL'].includes(directionOf(id)))
  const view = { ...authored, nodes }
  const order = new Map(nodes.map(({ id }, i) => [id, i]))
  const isGroup = new Set(groups.map(({ id }) => id))
  const placeOf = (id: string) =>
    isGroup.has(id) ? Math.min(...partsWithin(groups, id).map((part) => order.get(part)!)) : order.get(id)!
  /** From the outermost group in. */
  const pathOf = (id: string) => [id, ...groupsAround(groups, id)].reverse()
  function leadsBack({ from, to }: MeasuredEdge) {
    const [a, b] = [pathOf(from), pathOf(to)]
    const fork = a.findIndex((id, i) => id !== b[i])
    // A link between a group and what is in it has no other way round.
    return fork >= 0 && fork < b.length && placeOf(a[fork]) > placeOf(b[fork])
  }
  const turned = new Set(edges.flatMap((edge, i) => (leadsBack(edge) ? [i] : [])))
  const around = (edge: MeasuredEdge): MeasuredEdge => ({
    ...edge, from: edge.to, to: edge.from,
    ...(edge.ends && { ends: { from: edge.ends.to, to: edge.ends.from } }),
    ...(edge.words && { words: { from: edge.words.to, to: edge.words.from } }),
  })
  return { ahead: { ...view, edges: edges.map((edge, i) => (turned.has(i) ? around(edge) : edge)) }, turned }
}

/** Tells the engine what is particular to tables. */
function policyFor(
  view: MeasuredView,
  direction: Direction,
  directionOf: (id: string) => Direction,
  tables: Map<string, Roomy>,
  isUnder: boolean,
  notes: WidePlan,
): StructurePolicy {
  const besideAt = (id: string) => (isUnder || isAcross(directionOf(id)) ? 'V_BOTTOM H_CENTER' : 'H_RIGHT V_CENTER')
  const groups = new Map(view.groups.map(({ id }) => [id, roomAtGroup(view, id, isAcross(directionOf(id)))]))
  const ahead = Math.max(0, ...[...groups.values()].map((room) => room.ahead))
  return {
    direction,
    options: {
      'elk.layered.cycleBreaking.strategy': 'MODEL_ORDER',
      ...(ahead && {
        // Words at the outline of a group stand before the first bend.
        'elk.layered.spacing.edgeNodeBetweenLayers': String(Math.max(usualAhead, ahead)),
        // The engine fails on some groups with several links when this is on.
        'elk.layered.crossingMinimization.greedySwitchHierarchical.type': 'OFF',
      }),
    },
    gap: rankGap,
    // A link from a table to itself leaves and enters on the right.
    tipOf: ({ from, to }) => {
      if (from !== to || groups.has(from)) return
      const way = directionOf(from)
      return way === 'LR' ? 'ahead' : way === 'RL' ? 'behind' : 'right'
    },
    isShared: () => false,
    partOptions: (id) => ({
      'elk.portAlignment.default': 'CENTER',
      'elk.spacing.individual': 'elk.spacing.portPort:' + tables.get(id)!.pitch,
      'elk.nodeLabels.placement': 'OUTSIDE ' + besideAt(id),
      ...(notes.stacks.has(id) && noteSide(directionOf(id))),
    }),
    groupOptions(id): Record<string, string> {
      const { pitch } = groups.get(id)!
      return pitch ? { 'elk.spacing.portPort': String(pitch) } : {}
    },
    outsideLabel(id) {
      const table = tables.get(id)
      if (!table) return
      const { room, beside } = table
      return beside ?? noteLabel(notes, id, isAcross(directionOf(id)), room.top + room.bottom)
    },
    noteRoom(id) {
      const { width } = groups.get(id)!
      // A group that a link enters gets this at both sides of the link.
      return { width: view.edges.some(({ to }) => to === id) ? width / 2 : width, height: 0 }
    },
    textSize(edge: MeasuredEdge, across) {
      const text = edge.label ? linkText(edge, view.type === 'er' ? 'up' : undefined) : undefined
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
 * @throws {LayoutError} When some text has no clear space.
 */
export async function placeTables(
  view: MeasuredView,
  width: number,
  direction: Direction,
  notes: WidePlan,
  place: Placer,
  { bound, isUnder = false }: Bounds = {},
): Promise<Omit<Geometry, 'solves'>> {
  // A group that no link crosses can go its own way.
  const directionOf = directionAt(view, direction)
  const isLevelAt = (id: string) => isAcross(directionOf(id))
  // The drawing is read by the place of each link in the view, so nothing after them is drawn.
  const { ahead, turned } = facingAhead(view, directionOf)
  const bounded = bound ? { ...ahead, edges: [...ahead.edges, ...stackedInGroups(ahead, bound)] } : ahead
  const tables = new Map(ahead.nodes.map((node) => [node.id, withRoom(node, bounded, isLevelAt(node.id), isUnder)]))
  const roomy = [...tables.values()].map(({ box, room }): Box =>
    ({ ...box, w: box.w + room.left + room.right, h: box.h + room.top + room.bottom }))
  const structure = policyFor(ahead, direction, directionOf, tables, isUnder, notes)
  const engine = { compact: true, plain: true, gap: rankGap, tall: 0, layered: !!bound, quick: !!bound && isSlow(view, bound) }
  const graph = await solve(bounded, roomy, { ...engine, across: isAcross(direction), bound, structure }, place)
  const placed: Omit<Geometry, 'solves'> = project(withoutText(ahead), roomy, graph, width, undefined, true, undefined)
  const places = new Map(placed.boxes.map((box) => [box.id, box]))
  const boxes = view.nodes.map(({ id }): Box => {
    const { x, y } = places.get(id)!
    const { box, room } = tables.get(id)!
    return { ...box, x: x + room.left, y: y + room.top }
  })
  const geometry = { ...placed, boxes }
  meetOutlines(ahead, geometry, isLevelAt, !isAcross(direction), (id) => tables.get(id)!.pitch)
  for (const i of turned) geometry.routes[i].points.reverse()
  for (const [id, stack] of notes.stacks)
    boxes.push(...placeAtState(stack, boxes.find((box) => box.id === id)!, directionOf(id)))
  addWords(view, geometry.routes)
  addGroupLinks(view, geometry)
  requireLabels(view, geometry)
  frame(view, geometry, margin)
  return geometry
}
