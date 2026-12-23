/** Shares tables out over at most three columns, with related ones in different columns. */
import type { Edge } from '../contract.js'

/** What stands in a column. */
export interface Slab {
  id: string
  h: number
}

export const mostColumns = 3
/** What it costs to have a related part in the same column, and two columns away. */
const [sameColumn, twoAway] = [5000, 250]
/** How often one part can move to a better column after the first round. */
const moreRounds = 12
/** The middle column comes first, because a part there is next to both of the others. */
const byPreference = [1, 0, 2]

type Links = Pick<Edge, 'from' | 'to'>[]

function neighborsOf(slabs: Slab[], links: Links) {
  const neighbors = new Map(slabs.map(({ id }) => [id, new Set<string>()]))
  for (const { from, to } of links) {
    if (from === to) continue
    neighbors.get(from)!.add(to)
    neighbors.get(to)!.add(from)
  }
  return neighbors
}

/** Puts the columns the other way round when more links would then run to the right. */
function facingRight(columnOf: Map<string, number>, links: Links) {
  const ahead = links.reduce((sum, { from, to }) => sum + Math.sign(columnOf.get(to)! - columnOf.get(from)!), 0)
  return ahead < 0 ? new Map([...columnOf].map(([id, column]) => [id, mostColumns - 1 - column])) : columnOf
}

/** Leaves out the columns that nothing is in. */
function inColumns(slabs: Slab[], columnOf: Map<string, number>): Slab[][] {
  const count = Math.max(...columnOf.values()) + 1
  return Array.from({ length: count }, (_, i) => slabs.filter(({ id }) => columnOf.get(id) === i))
    .filter((column) => column.length)
}

/** Gives each part the cheapest column, the most linked first, and then moves one at a time while that helps. */
export function shareOut(slabs: Slab[], links: Links): Slab[][] {
  const neighbors = neighborsOf(slabs, links)
  const linkCount = (id: string) => links.filter(({ from, to }) => from === id || to === id).length
  const order = slabs.toSorted((a, b) => linkCount(b.id) - linkCount(a.id))
  const columnOf = new Map<string, number>()
  const heights = [0, 0, 0]
  function costOf({ id, h }: Slab, column: number) {
    const own = columnOf.get(id) === column ? h : 0
    const distances = [...neighbors.get(id)!].flatMap((other) => {
      const at = columnOf.get(other)
      return at === undefined ? [] : [Math.abs(at - column)]
    })
    const related = distances.reduce((sum, d) => sum + (d === 0 ? sameColumn : d === 2 ? twoAway : 0), 0)
    return related + heights[column] - own
  }
  /** Tells whether the part went to another column. */
  function moveToCheapest(slab: Slab) {
    const now = columnOf.get(slab.id)
    let best = now ?? byPreference[0]
    for (const column of byPreference) if (costOf(slab, column) < costOf(slab, best)) best = column
    if (best === now) return false
    if (now !== undefined) heights[now] -= slab.h
    heights[best] += slab.h
    columnOf.set(slab.id, best)
    return true
  }
  for (const slab of order) moveToCheapest(slab)
  for (let round = 0; round < moreRounds; round++) if (!order.some(moveToCheapest)) break
  return inColumns(slabs, facingRight(columnOf, links))
}

/** Puts each part one rank after the last one that leads to it. Links back to an earlier part count for nothing. */
export function ranksOf(ids: string[], links: Links): Map<string, number> {
  const ranks = new Map<string, number>()
  const open = new Set<string>()
  function rankOf(id: string): number {
    if (ranks.has(id)) return ranks.get(id)!
    open.add(id)
    const before = links.filter(({ from, to }) => to === id && !open.has(from)).map(({ from }) => rankOf(from) + 1)
    open.delete(id)
    const rank = Math.max(0, ...before)
    ranks.set(id, rank)
    return rank
  }
  for (const id of ids) rankOf(id)
  return ranks
}

/**
 * Gives each rank a column, for a drawing that has to go across.
 *
 * @returns Nothing when that takes more than three columns.
 */
export function byRank(slabs: Slab[], links: Links, reversed: boolean): Slab[][] | undefined {
  const ranks = ranksOf(slabs.map(({ id }) => id), links)
  const last = Math.max(...ranks.values())
  if (last >= mostColumns) return
  return inColumns(slabs, reversed ? new Map([...ranks].map(([id, rank]) => [id, last - rank])) : ranks)
}

/**
 * Folds a chain of classes back at the end of each row when that keeps every relation between neighbors.
 * The first row runs toward the left, so the next row reads to the right under it.
 */
export function foldedColumns(slabs: Slab[], links: Links): Map<string, number> | undefined {
  if (slabs.length <= mostColumns || links.length < slabs.length - 1) return
  const index = new Map(slabs.map(({ id }, i) => [id, i]))
  const column = (i: number) => Math.floor(i / mostColumns) % 2 ? i % mostColumns : mostColumns - 1 - i % mostColumns
  const pairs = new Set<string>()
  for (const { from, to } of links) {
    const [a, b] = [index.get(from)!, index.get(to)!].sort((a, b) => a - b)
    const pair = a + ',' + b
    if (a === b || pairs.has(pair)) return
    if (b > a + 1 && (column(a) !== column(b) || b - a >= 2 * mostColumns)) return
    pairs.add(pair)
  }
  for (let i = 1; i < slabs.length; i++) if (!pairs.has((i - 1) + ',' + i)) return
  return new Map(slabs.map(({ id }, i) => [id, column(i)]))
}
