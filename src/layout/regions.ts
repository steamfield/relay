/** Stacks the regions of a composite state. */
import type { ElkExtendedEdge, ElkNode } from 'elkjs/lib/elk-api.js'
import type { Group, Point, View } from '../contract.js'
import { groupsAround } from '../groups.js'
import type { GroupStyle } from './nesting.js'
import type { MeasuredEdge } from './own-group.js'

/** Between two regions. */
export const regionGap = 12
/** From a region to the outline of its composite state on a wide page. */
export const regionsInset = 12
/** From the top of a composite state to its first region, or to its note. */
export const regionsTop = 38
/** From a region to the first link beside it, between two of them, and to the outline. */
export const lanePitch = 12
/** What the text of a link takes beside it, with room for a level stretch as long as the text. */
const besideText = 28

type Groups = Group[]

/** The regions of a composite state from the first to the last. */
export const regionsOf = (groups: Groups, id: string) =>
  groups.filter(({ parent, region }) => parent === id && region).sort((a, b) => a.region!.index - b.region!.index)

/** No author can write these: an ID has no line break. */
export const page = 'page\n'
export const rowId = (row: number) => `row ${row}\n`

/** The groups that only fold a wide drawing into rows. They are never drawn. */
export const isFold = ({ id }: Pick<Group, 'id'>) => id === page || id.startsWith('row ') && id.endsWith('\n')

/** From the end of a row to its first and last part, so a link has room to end there. */
const rowSide = 14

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

/** The port at the other side of the outline: a link that enters a region leaves the outline around it. */
export const facing = (port: string) => (port.startsWith('in') ? port.replace('in', 'out') : port.replace('out', 'in'))

/** Where links meet the left or right of a composite state, on their way to or from a region. */
export type Crossings = Map<string, { side: string; y: number }>

/** A region as the engine placed it, wide enough for the widest one. */
export function widen(region: ElkNode, edges: ElkExtendedEdge[], w: number, share: number) {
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
export interface Holder {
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

export const contentsOf = (regions: PlacedRegion[], lanes: ElkExtendedEdge[]) =>
  ({ children: regions.map(({ node }) => node), edges: [...regions.flatMap(({ edges }) => edges), ...lanes] })

/** A link that Relay drew itself, in the engine's own form. */
export function drawnLink(link: number, container: string, [startPoint, ...rest]: Point[]): ElkExtendedEdge {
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
