/** Stacks the regions of a composite state, and takes links in and out of them. */
import type { ElkExtendedEdge, ElkNode, ElkPort } from 'elkjs/lib/elk-api.js'
import type { Edge, Geometry, Group, Point, View } from '../contract.js'
import { groupsAround } from '../groups.js'
import { barPitch, barReach, corners } from './marks.js'
import { ownGroupLinks, type GroupStyle } from './nesting.js'
import type { MeasuredEdge, MeasuredView } from './own-group.js'

/** Between two regions. */
export const regionGap = 12
/** From a region to the outline of its composite state on a wide page. */
export const regionsInset = 12
/** From the top of a composite state to its first region, or to its note. */
export const regionsTop = 38
/** From a region to the first link beside it, between two of them, and to the outline. */
const lanePitch = 12
/** What the text of a link takes beside it, with room for a level stretch as long as the text. */
const besideText = 28
/** Between two links that end on a composite state, and from one of them to a corner. */
const portPitch = 16

type Groups = Group[]

/** The regions of a composite state from the first to the last. */
export const regionsOf = (groups: Groups, id: string) =>
  groups.filter(({ parent, region }) => parent === id && region).sort((a, b) => a.region!.index - b.region!.index)

const regionsAround = (groups: Groups, id: string) =>
  groupsAround(groups, id).filter((around) => groups.find((group) => group.id === around)!.region)

/** A region has a smaller heading than the composite state around it, and more room than a phone's groups. */
export const regionStyle = (group: Group, style: GroupStyle): GroupStyle =>
  group.region ? { ...style, headingY: 19, size: 13, band: 28 } : style

/** The same on a wide page. */
export function wideRegionStyle(group: Group, style: GroupStyle): GroupStyle {
  if (isFold(group)) return { ...style, side: rowSide, top: 0 }
  return group.region ? { ...regionStyle(group, style), side: 16, top: 36 } : style
}

/** Puts the parts of each composite state in the order of its regions. Other parts keep their places. */
export function inRegionOrder(nodes: View['nodes'], groups: Groups): View['nodes'] {
  const ordered = [...nodes]
  const holders = groups
    .filter(({ id }) => regionsOf(groups, id).length)
    .sort((a, b) => groupsAround(groups, a.id).length - groupsAround(groups, b.id).length)
  for (const { id } of holders) {
    const regions = regionsOf(groups, id).map((region) => region.id)
    const indexOf = (part: string) => regions.findIndex((region) => groupsAround(groups, part).includes(region))
    const slots = [...ordered.keys()].filter((i) => indexOf(ordered[i].id) >= 0)
    const parts = slots.map((i) => ordered[i]).sort((a, b) => indexOf(a.id) - indexOf(b.id))
    for (const [i, slot] of slots.entries()) ordered[slot] = parts[i]
  }
  return ordered
}

/** The regions a link leaves, from the inside out, and those it enters, from the outside in. */
export function regionsCrossed(groups: Groups, { from, to }: Pick<Edge, 'from' | 'to'>) {
  const [left, entered] = [regionsAround(groups, from), regionsAround(groups, to)]
  return {
    leaves: left.filter((id) => !entered.includes(id)),
    enters: entered.filter((id) => !left.includes(id)).reverse(),
  }
}

/** The composite state whose regions a link connects. Nothing for a link that comes from outside, or stays in one. */
export function acrossRegions(groups: Groups, edge: Pick<Edge, 'from' | 'to'>): string | undefined {
  const { leaves, enters } = regionsCrossed(groups, edge)
  const parentOf = (id?: string) => groups.find((group) => group.id === id)?.parent
  const parent = parentOf(leaves.at(-1))
  return parent === parentOf(enters[0]) ? parent : undefined
}

/** The engine's name for the part of a link that is inside a region it crosses. */
export const pieceId = (link: number, region: string) => `e${link}@${region}`

/** The engine's names for every part of a link, from its start to its end. */
export function piecesOfLink(groups: Groups, edge: Pick<Edge, 'from' | 'to'>, link: number): string[] {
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

/** The port at the other side of the outline: a link that enters a region leaves the outline around it. */
const facing = (port: string) => (port.startsWith('in') ? port.replace('in', 'out') : port.replace('out', 'in'))

/** Where links meet the left or right of a composite state, on their way to or from a region. */
export type Crossings = Map<string, { side: string; y: number }>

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

/** A region as the engine placed it, wide enough for the widest one. */
function widen(region: ElkNode, edges: ElkExtendedEdge[], w: number, share: number) {
  const own = region.width!
  const by = Math.round((w - own) * share)
  for (const child of region.children ?? []) child.x! += by
  for (const edge of edges) {
    if ((edge as { container?: string }).container !== region.id) continue
    for (const { startPoint, bendPoints = [], endPoint } of edge.sections ?? [])
      for (const point of [startPoint, ...bendPoints, endPoint])
        point.x = point.x === 0 ? 0 : point.x === own ? w : point.x + by
  }
  region.width = w
}

/** A region that the engine placed by itself, with its links. */
export interface PlacedRegion {
  node: ElkNode
  edges: ElkExtendedEdge[]
}

/** What `stackRegions` needs to know about the composite state. */
interface Holder {
  id: string
  direction: View['direction']
  /** The room its heading needs. */
  least: number
  /** Measures its notes at a width, and says how much height they take. */
  noteHeight(width: number): number
  /** The links from one region to another. */
  between: { edge: MeasuredEdge; link: number }[]
}

/**
 * Puts regions one below the other, all as wide as the widest, with the links between them on their right.
 *
 * @returns The composite state as the engine sees it, what is in it, and where links go through its outline.
 */
export function stackRegions(regions: PlacedRegion[], { id, direction, least, noteHeight, between }: Holder) {
  const w = Math.ceil(Math.max(least - 2 * regionsInset, ...regions.map(({ node }) => node.width!)))
  const crossings: Crossings = new Map()
  let y = regionsTop + noteHeight(w)
  for (const { node, edges } of regions) {
    widen(node, edges, w, { LR: 0, RL: 1, TB: 0.5, BT: 0.5 }[direction])
    node.height = Math.ceil(node.height!)
    Object.assign(node, { x: regionsInset, y })
    for (const port of node.ports ?? [])
      crossings.set(facing(port.id), { side: port.x! > 0 ? 'EAST' : 'WEST', y: Math.round(y + port.y!) })
    y += node.height + regionGap
  }
  const { lanes, reach } = lanesBetween(between, crossings, regionsInset + w, id)
  const width = Math.max(regionsInset + w, reach) + regionsInset
  return { width, height: y - regionGap + regionsInset, crossings, contents: contentsOf(regions, lanes) }
}

const contentsOf = (regions: PlacedRegion[], lanes: ElkExtendedEdge[]) =>
  ({ children: regions.map(({ node }) => node), edges: [...regions.flatMap(({ edges }) => edges), ...lanes] })

/** A link that Relay drew itself, in the engine's own form. */
function drawnLink(link: number, container: string, [startPoint, ...rest]: Point[]): ElkExtendedEdge {
  const id = 'e' + link
  const section = { id, startPoint, bendPoints: rest.slice(0, -1), endPoint: rest.at(-1)! }
  return { id, sources: [], targets: [], container, sections: [section] } as ElkExtendedEdge
}

/** Runs the links between regions down their right, the shortest nearest. */
function lanesBetween(between: Holder['between'], crossings: Crossings, right: number, container: string) {
  const spans = between.map(({ edge, link }) => {
    const [start, end] = [crossings.get('out' + link)!.y, crossings.get('in' + link)!.y]
    return { edge, link, start, end, length: Math.abs(end - start) }
  }).sort((a, b) => a.length - b.length)
  let x = right
  const lanes = spans.map(({ edge, link, start, end }) => {
    x += edge.text ? Math.ceil(edge.text.w) + besideText : lanePitch
    return drawnLink(link, container, [{ x: right, y: start }, { x, y: start }, { x, y: end }, { x: right, y: end }])
  })
  return { lanes, reach: x }
}

/** The places nearest to the middle of a side that keep off the ones taken. */
function placesOn(length: number, count: number, taken: number[]): number[] {
  const middle = Math.round(length / 2)
  const places: number[] = []
  for (let away = 0; places.length < count && away < 8 * length; away += 4)
    for (const place of away ? [middle - away, middle + away] : [middle])
      if (places.length < count && [...taken, ...places].every((other) => Math.abs(other - place) >= portPitch))
        places.push(place)
  return places.sort((a, b) => a - b)
}

/** Gives every port of a composite state its place: where a region has the link, or near the middle of the side. */
export function placePorts(ports: ElkPort[], { width, height, crossings }: ReturnType<typeof stackRegions>) {
  for (const side of ['WEST', 'EAST', 'NORTH', 'SOUTH']) {
    const upright = side === 'WEST' || side === 'EAST'
    const here = ports.filter((port) => port.layoutOptions!['elk.port.side'] === side)
    const free = here.filter((port) => !crossings.has(port.id))
    const taken = here.flatMap((port) => crossings.get(port.id)?.y ?? [])
    const places = placesOn(upright ? height : width, free.length, taken)
    const across = { WEST: 0, NORTH: 0, EAST: width, SOUTH: height }[side]
    for (const port of here) {
      const along = crossings.get(port.id)?.y ?? places[free.indexOf(port)]
      Object.assign(port, upright ? { x: across, y: along } : { x: along, y: across })
    }
  }
}

/**
 * Makes a bar as long as the regions it leads to are apart, so that its links run straight.
 *
 * @param crossings - Where links go through the outline of one composite state.
 * @returns Nothing for a bar that has fewer than two of those links on one side.
 */
export function longBar(bar: ElkNode, crossings: Crossings): ElkNode | undefined {
  const heightOf = (port: string) => crossings.get(facing(port))?.y
  const sideOf = (port: ElkPort) => port.layoutOptions!['elk.port.side']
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

/** No author can write these: an ID has no line break. */
const page = 'page\n'
const rowId = (row: number) => `row ${row}\n`

/** The groups that only fold a wide drawing into rows. They are never drawn. */
export const isFold = ({ id }: Pick<Group, 'id'>) => id === page || id.startsWith('row ') && id.endsWith('\n')

/** From the end of a row to its first and last part, so a link has room to end there. */
const rowSide = 14
/** Between two rows without a link between them, and from a row to the nearest link. */
const rowGap = 24
/** From a link between two rows to the text above it. */
const aboveLink = 16
/** What a row gives up to the links at both of its ends, as far as can be told before there are any. */
const foldLanes = 60

/** What stands by itself in a drawing: a part with its notes, or an outermost group. */
interface Column {
  ids: string[]
  left: number
  right: number
}

/** Splits a drawing that goes across into columns, which share no place from left to right. */
function columnsOf({ nodes, groups }: View, { boxes, groups: outlines }: Pick<Geometry, 'boxes' | 'groups'>): Column[] {
  const partOf = new Map(nodes.map(({ id, attached }) => [id, attached ?? id]))
  const outermost = (id: string) => groupsAround(groups, id).at(-1) ?? id
  const columns: Column[] = []
  for (const { id, x, w } of [...boxes, ...outlines].sort((a, b) => a.x - b.x)) {
    const unit = outermost(partOf.get(id) ?? id)
    const last = columns.at(-1)
    if (!last || x >= last.right) columns.push({ ids: [unit], left: x, right: x + w })
    else Object.assign(last, { ids: [...last.ids, unit], right: Math.max(last.right, x + w) })
  }
  return columns
}

/**
 * Folds a drawing that is too wide into rows, where the fewest links pass. The engine can fold too, but it puts
 * a composite state with regions in one column with what is above it, which leaves the drawing as wide.
 *
 * @param drawn - The same view in one row.
 * @returns The view with a group around each row, or nothing when a column alone is too wide.
 */
export function foldIntoRows<V extends View>(
  view: V,
  drawn: Pick<Geometry, 'boxes' | 'groups'>,
  width: number,
): V | undefined {
  const columns = columnsOf(view, drawn)
  if (view.direction === 'RL') columns.reverse()
  const columnOf = (id: string) => {
    const unit = groupsAround(view.groups, id).at(-1) ?? id
    return columns.findIndex(({ ids }) => ids.includes(unit))
  }
  const spans = view.edges.map(({ from, to }) => [columnOf(from), columnOf(to)].sort((a, b) => a - b))
  const passing = (cut: number) => spans.filter(([first, last]) => first < cut && cut <= last).length
  const fits = (start: number, end: number) => {
    const row = columns.slice(start, end)
    return Math.max(...row.map(({ right }) => right)) - Math.min(...row.map(({ left }) => left)) <= width - foldLanes
  }
  /** The best cuts for the columns up to each one: the fewest rows, then the fewest links between them. */
  const best: ({ cuts: number[]; links: number } | undefined)[] = [{ cuts: [], links: 0 }]
  for (let end = 1; end <= columns.length; end++)
    for (let start = 0; start < end; start++) {
      const before = best[start]
      if (!before || !fits(start, end)) continue
      const option = { cuts: [...before.cuts, start], links: before.links + (start && passing(start)) }
      const known = best[end]
      const isBetter = !known || option.cuts.length < known.cuts.length ||
        (option.cuts.length === known.cuts.length && option.links <= known.links)
      if (isBetter) best[end] = option
    }
  const cuts = best[columns.length]?.cuts
  if (!cuts || cuts.length < 2) return
  const rowOf = (id: string) => rowId(cuts.findLastIndex((cut) => cut <= columnOf(id)) + 1)
  const fold = (id: string, nodes: string[]) => ({ id, label: '', nodes, inside: null })
  const loose = view.nodes.filter((node) => node.group === null)
  return {
    ...view,
    nodes: view.nodes.map((node) => (node.group === null ? { ...node, group: rowOf(node.id) } : node)),
    groups: [
      ...view.groups.map((group) => (group.parent === undefined ? { ...group, parent: rowOf(group.id) } : group)),
      fold(page, []),
      ...cuts.map((_, i) => ({
        ...fold(rowId(i + 1), loose.filter(({ id }) => rowOf(id) === rowId(i + 1)).map(({ id }) => id)),
        parent: page,
        region: { index: i + 1, count: cuts.length },
      })),
    ],
  }
}

/**
 * Puts the rows of a folded drawing one below the other. A link to another row leaves at the end of its row, runs
 * back between the rows, and comes in at the start.
 */
export function stackRows(rows: PlacedRegion[], { id, direction, between }: Pick<Holder, 'id' | 'direction' | 'between'>) {
  const w = Math.ceil(Math.max(...rows.map(({ node }) => node.width!)))
  const rowOf = (port: string) => rows.findIndex(({ node }) => node.ports?.some((other) => other.id === port))
  const heightOf = (port: string) => rows[rowOf(port)].node.ports!.find((other) => other.id === port)!.y!
  const links = between.map(({ edge, link }) => {
    const [source, target] = [rowOf(facing('out' + link)), rowOf(facing('in' + link))]
    const above = target > source ? target : target + 1
    return { edge, link, source, target, above, leaves: heightOf(facing('out' + link)) }
  })
  // The highest one that leaves a row goes furthest out, so it doesn't cross the others there.
  const outward = links.toSorted((a, b) => a.source - b.source || b.leaves - a.leaves)
  const left = lanePitch * links.length
  const crossings: Crossings = new Map()
  const channels = new Map<number, number>()
  let y = 0
  for (const [i, { node, edges }] of rows.entries()) {
    y = placeChannels(i, y)
    widen(node, edges, w, direction === 'RL' ? 1 : 0)
    node.height = Math.ceil(node.height!)
    Object.assign(node, { x: left, y })
    for (const port of node.ports ?? [])
      crossings.set(facing(port.id), { side: port.x! > 0 ? 'EAST' : 'WEST', y: Math.round(y + port.y!) })
    y += node.height
  }
  const height = placeChannels(rows.length, y)
  return { width: left + w + left, height, crossings, contents: contentsOf(rows, outward.map(lane)) }

  /** Gives the links that run above a row their heights, and says where the row starts. */
  function placeChannels(row: number, from: number) {
    let last = from
    for (const { edge, link } of outward.filter(({ above }) => above === row)) {
      last += (last === from ? rowGap - lanePitch : 0) + lanePitch + (edge.text ? aboveLink + edge.text.rise : 0)
      channels.set(link, last)
    }
    return row === 0 || (row === rows.length && last === from) ? last : last + rowGap
  }
  function lane({ link }: (typeof links)[number], i: number) {
    const [start, end] = [crossings.get('out' + link)!, crossings.get('in' + link)!]
    const at = (side: string, away: number) => (side === 'EAST' ? left + w + away : left - away)
    const y = channels.get(link)!
    // One that comes in at the same side just goes down there.
    if (start.side === end.side) {
      const x = at(start.side, lanePitch * (i + 1))
      return drawnLink(link, id, [
        { x: at(start.side, 0), y: start.y }, { x, y: start.y }, { x, y: end.y }, { x: at(end.side, 0), y: end.y },
      ])
    }
    // The innermost at the end of one row is the outermost at the start of the next.
    const [out, back] = [at(start.side, lanePitch * (i + 1)), at(end.side, lanePitch * (links.length - i))]
    return drawnLink(link, id, [
      { x: at(start.side, 0), y: start.y }, { x: out, y: start.y }, { x: out, y },
      { x: back, y }, { x: back, y: end.y }, { x: at(end.side, 0), y: end.y },
    ])
  }
}
