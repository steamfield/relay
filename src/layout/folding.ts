/** Folds a drawing with regions that is too wide for the page into rows. */
import type { Geometry, View } from '../contract.js'
import { groupsAround } from '../groups.js'
import {
  contentsOf, drawnLink, facing, lanePitch, page, rowId, widen, type Crossings, type Holder, type PlacedRegion,
} from './regions.js'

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
