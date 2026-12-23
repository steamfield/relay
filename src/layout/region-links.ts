/** Takes links in and out of the regions of a composite state. */
import type { ElkNode, ElkPort } from 'elkjs/lib/elk-api.js'
import type { Edge, Group, Point, View } from '../contract.js'
import { groupsAround } from '../groups.js'
import { barPitch, barReach, corners } from './marks.js'
import { ownGroupLinks } from './nesting.js'
import type { MeasuredEdge, MeasuredView } from './own-group.js'
import { facing, page, type Crossings, type stackRegions } from './regions.js'

/** Between two links that end on a composite state, and from one of them to a corner. */
const portPitch = 16

const regionsAround = (groups: Group[], id: string) =>
  groupsAround(groups, id).filter((around) => groups.find((group) => group.id === around)!.region)

/** The regions a link leaves, from the inside out, and those it enters, from the outside in. */
export function regionsCrossed(groups: Group[], { from, to }: Pick<Edge, 'from' | 'to'>) {
  const [left, entered] = [regionsAround(groups, from), regionsAround(groups, to)]
  return {
    leaves: left.filter((id) => !entered.includes(id)),
    enters: entered.filter((id) => !left.includes(id)).reverse(),
  }
}

/** The composite state whose regions a link connects. Nothing for a link that comes from outside, or stays in one. */
export function acrossRegions(groups: Group[], edge: Pick<Edge, 'from' | 'to'>): string | undefined {
  const { leaves, enters } = regionsCrossed(groups, edge)
  const parentOf = (id?: string) => groups.find((group) => group.id === id)?.parent
  const parent = parentOf(leaves.at(-1))
  return parent === parentOf(enters[0]) ? parent : undefined
}

/** The engine's name for the part of a link that is inside a region it crosses. */
export const pieceId = (link: number, region: string) => `e${link}@${region}`

/** The engine's names for every part of a link, from its start to its end. */
export function piecesOfLink(groups: Group[], edge: Pick<Edge, 'from' | 'to'>, link: number): string[] {
  const { leaves, enters } = regionsCrossed(groups, edge)
  return [...leaves.map((id) => pieceId(link, id)), 'e' + link, ...enters.map((id) => pieceId(link, id))]
}

/** Moves the end of a level stretch to a height, with the bend before it. The other end of the link stays. */
function levelEnd(points: Point[], y: number) {
  const [end, next] = points
  if (points.length > 2 && next.y === end.y) next.y = y
  end.y = y
}

/**
 * Joins the parts of a link at the outlines of regions. What is outside follows what is inside where rounding
 * moved them apart by a pixel.
 *
 * @param middle - Which of them is outside every region that the link crosses.
 */
export function joinPieces(pieces: Point[][], middle: number): Point[] {
  for (let i = 0; i < middle; i++) levelEnd(pieces[i + 1], pieces[i].at(-1)!.y)
  for (let i = pieces.length - 1; i > middle; i--) {
    const outer = pieces[i - 1].toReversed()
    levelEnd(outer, pieces[i][0].y)
    pieces[i - 1] = outer.reverse()
  }
  return corners(pieces.flat())
}

/**
 * Regions are entered at one side and left at the other, except by a link from one to the other.
 *
 * @param end - Which end of the link is in the region.
 */
function crossingSide(view: View, edge: Edge, end: 'from' | 'to', direction: View['direction']): string {
  const { nodes, groups, edges } = view
  const holder = acrossRegions(groups, edge)
  if (holder !== undefined && holder !== page) return 'EAST'
  // All but the first link to an end mark meet it from the side, so one from another row needn't go around this one.
  const isEnd = nodes.some(({ id, mark }) => id === edge.to && mark === 'end')
  const isLast = isEnd && edges.find(({ to }) => to === edge.to) !== edge
  const entersAtEnd = holder === page && isLast && !edge.label
  return (end === 'to' && !entersAtEnd) === (direction === 'RL') ? 'EAST' : 'WEST'
}

/** A link, or the part of it that is in one scope: the whole drawing, or a group that is laid out by itself. */
export interface ScopedLink {
  edge: MeasuredEdge
  /** Its place in the view. */
  i: number
  /** What the engine sees at both ends. A composite state stands for what is in its regions. */
  from: string
  to: string
  /** Where it goes through the outline of a composite state or a region. */
  sides: { from?: string; to?: string }
  /** The region it is in, when it goes on outside. */
  region?: string
}

/**
 * Finds the part of every link that belongs to a scope.
 *
 * @param isApart - Tells whether a group is laid out by itself.
 * @param direction - The way the whole drawing goes.
 */
export function linksByScope(view: MeasuredView, isApart: (id: string) => boolean, direction: View['direction']) {
  const { groups, edges } = view
  const own = ownGroupLinks(view)
  const byId = new Map(groups.map((group) => [group.id, group]))
  /** What stands for the end of a link in a scope. Nothing when the end is outside. */
  function endIn(scope: string | undefined, id: string): { id: string; region?: string } | undefined {
    const scopes = groupsAround(groups, id).filter(isApart)
    const depth = scope === undefined ? scopes.length : scopes.indexOf(scope)
    if (depth < 0) return
    const inner = scopes[depth - 1]
    if (inner === undefined) return { id }
    return byId.get(inner)!.region ? { id: byId.get(inner)!.parent!, region: inner } : { id: inner }
  }
  return (scope: string | undefined): ScopedLink[] => edges.flatMap((edge, i): ScopedLink[] => {
    const [from, to] = [endIn(scope, edge.from), endIn(scope, edge.to)]
    if (own.has(edge.id) || (!from && !to)) return []
    // What stays inside one of the parts here is placed with that part.
    if (from && from.id === to?.id && (from.id !== edge.from || edge.from !== edge.to)) return []
    const side = (end: 'from' | 'to') => crossingSide(view, edge, end, direction)
    const sides = {
      ...((!from || from.region) && { from: side(from ? 'from' : 'to') }),
      ...((!to || to.region) && { to: side(to ? 'to' : 'from') }),
    }
    const isPiece = !from || !to
    return [{ edge, i, from: from?.id ?? scope!, to: to?.id ?? scope!, sides, ...(isPiece && { region: scope! }) }]
  })
}

/** The places nearest to the middle of a side that keep off the ones taken. */
function placesOn(length: number, count: number, taken: number[]): number[] {
  const middle = Math.round(length / 2)
  const places: number[] = []
  for (let away = 0; places.length < count && away <= middle - portPitch; away += 4)
    for (const place of away ? [middle - away, middle + away] : [middle])
      if (places.length < count && place <= length - portPitch &&
        [...taken, ...places].every((other) => Math.abs(other - place) >= portPitch))
        places.push(place)
  return places.sort((a, b) => a - b)
}

const sideOf = (port: ElkPort) => port.layoutOptions!['elk.port.side']

/** The top and bottom ports spread out from the middle, one pitch at a time on each side. */
export function portWidth(ports: ElkPort[], heading: number): number {
  const count = (side: string) => ports.filter((port) => sideOf(port) === side).length
  const top = count('NORTH')
  const steps = Math.floor(Math.max(top, count('SOUTH')) / 2)
  const corners = (steps + 1) * portPitch
  // At the top the heading can go after the last port, with 10 px on each side.
  const beside = top ? Math.floor((top - 1) / 2) * portPitch + heading + 20 : 0
  return 2 * Math.max(corners, beside)
}

/** Fits the side ports around the links through the regions before placing the bottom ports. */
export function placePorts(ports: ElkPort[], outline: ReturnType<typeof stackRegions>) {
  const { width, height, crossings } = outline
  for (const side of ['WEST', 'EAST', 'NORTH', 'SOUTH']) {
    const upright = side === 'WEST' || side === 'EAST'
    const here = ports.filter((port) => sideOf(port) === side)
    const free = here.filter((port) => !crossings.has(port.id))
    const taken = here.flatMap((port) => crossings.get(port.id)?.y ?? [])
    let places = placesOn(upright ? outline.height : width, free.length, taken)
    while (upright && places.length < free.length) {
      outline.height += (free.length - places.length) * portPitch
      places = placesOn(outline.height, free.length, taken)
    }
    const across = { WEST: 0, NORTH: 0, EAST: width, SOUTH: outline.height }[side]
    for (const port of here) {
      const along = crossings.get(port.id)?.y ?? places[free.indexOf(port)]
      Object.assign(port, upright ? { x: across, y: along } : { x: along, y: across })
    }
  }
  // Keep the last region the usual distance from the bottom without moving any crossing.
  if (outline.height > height) outline.contents.children.at(-1)!.height! += outline.height - height
}

/**
 * Makes a bar as long as the regions it leads to are apart, so that its links run straight.
 *
 * @param crossings - Where links go through the outline of one composite state.
 * @returns Nothing for a bar that has fewer than two of those links on one side.
 */
export function longBar(bar: ElkNode, crossings: Crossings): ElkNode | undefined {
  const heightOf = (port: string) => crossings.get(facing(port))?.y
  const sides = Map.groupBy(bar.ports ?? [], sideOf)
  if ([...sides.keys()].some((side) => side !== 'WEST' && side !== 'EAST')) return
  const aligned = [...sides.values()].find((ports) => ports.filter(({ id }) => heightOf(id) !== undefined).length > 1)
  if (!aligned) return
  const heights = aligned.flatMap(({ id }) => heightOf(id) ?? [])
  const top = Math.min(...heights) - barReach
  let last = Math.max(...heights) - top
  const places = new Map(aligned.map(({ id }) => {
    const y = heightOf(id)
    return [id, y === undefined ? (last += barPitch) : y - top]
  }))
  const middle = last / 2
  const others = (bar.ports ?? []).filter((port) => !aligned.includes(port))
  const first = middle - (barPitch * (others.length - 1)) / 2
  for (const [i, { id }] of others.entries()) places.set(id, first + barPitch * i)
  const above = Math.max(0, barReach - first)
  const height = Math.max(last, first + barPitch * others.length) + above + barReach
  const ports = bar.ports!.map((port) => ({
    ...port, x: sideOf(port) === 'WEST' ? 0 : bar.width!, y: places.get(port.id)! + above,
  }))
  return { ...bar, height, ports, layoutOptions: { ...bar.layoutOptions, 'elk.portConstraints': 'FIXED_POS' } }
}
