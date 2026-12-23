/** Puts the tables of each column in order and at a height, with room for the links that pass between them. */
import type { Slab } from './three-columns.js'

/** A link between two columns or within one, from left to right. */
export interface Run {
  /** The link's place in the view. */
  i: number
  left: string
  right: string
  /** The columns of both ends. */
  columns: [number, number]
  /** How much taller its text is than one line, or nothing without text. */
  rise?: number
}

/** Links on the two sides of a gap end on heights that are this far apart at least, so none runs into another. */
export const grid = 20
/** Between two tables. */
const slabGap = 40
/** From a table to a link that passes under or over it. */
const passing = 10
/** From a link's text, which stands above it, to what is over that. */
const overText = 29
/** From the top of a table to its first link, with the words above that. */
export const toFirstPort = 24

/** Every other column has its links half a step lower, and all tables start on the same steps. */
export const phaseOf = (column: number) => (column % 2) * (grid / 2)
export const snapUp = (y: number, phase: number) => Math.ceil((y - phase) / grid) * grid + phase
export const snapDown = (y: number, phase: number) => Math.floor((y - phase) / grid) * grid + phase
const topPhase = -toFirstPort

/** What a passing link takes from the line above it. */
const roomFor = ({ rise }: Run) => (rise === undefined ? grid : Math.ceil((overText + rise) / grid) * grid)
const isPassing = ({ columns: [left, right] }: Run) => right - left === 2
const sum = (values: number[]) => values.reduce((total, value) => total + value, 0)

/** Where every table and every passing link is. */
export interface Stacks {
  tops: Map<string, number>
  /** The height of each link that passes the middle column, by its place in the view. */
  lines: Map<number, number>
}

const stacked = (column: Slab[]) => {
  let y = 0
  return column.map(({ id, h }) => {
    const middle = y + h / 2
    y += h + slabGap
    return { id, middle, bottom: y - slabGap / 2 }
  })
}

/** Orders each column so that links are short. One table moves at a time, as long as that makes a difference. */
export function orderColumns(columns: Slab[][], runs: Run[]): Slab[][] {
  function lengthOf(order: Slab[][]) {
    const places = order.map(stacked)
    const middles = new Map(places.flat().map(({ id, middle }) => [id, middle]))
    const gaps = [-slabGap / 2, ...(places[1] ?? []).map(({ bottom }) => bottom)]
    return sum(runs.map((run) => {
      const [a, b] = [middles.get(run.left)!, middles.get(run.right)!]
      if (!isPassing(run)) return Math.abs(a - b)
      return Math.min(...gaps.map((y) => Math.abs(a - y) + Math.abs(b - y)))
    }))
  }
  let best = columns
  let least = lengthOf(best)
  function improve(): boolean {
    let isBetter = false
    for (const [c, { length }] of columns.entries())
      for (let from = 0; from < length; from++)
        for (let to = 0; to < length; to++) {
          if (from === to) continue
          const moved = best[c].toSpliced(from, 1).toSpliced(to, 0, best[c][from])
          const order = best.with(c, moved)
          const total = lengthOf(order)
          if (total >= least) continue
          ;[best, least, isBetter] = [order, total, true]
        }
    return isBetter
  }
  const mostRounds = 6
  for (let round = 0; round < mostRounds; round++) if (!improve()) break
  return best
}

/** A table this close to the height of one it's linked to starts level with it, so that rows of tables look even. */
const evenWithin = 50
/** How often the columns move toward each other. */
const passes = 6

/** Finds a height for every table, near the ones it's related to, and one for every link that passes the middle. */
export function placeStacks(columns: Slab[][], runs: Run[]): Stacks {
  const heights = new Map(columns.flat().map(({ id, h }) => [id, h]))
  const tops = new Map<string, number>()
  const middle = (id: string) => tops.get(id)! + heights.get(id)! / 2
  const passingRuns = runs.filter(isPassing)
  const center = columns.length === 3 ? columns[1] : []
  /** The links that pass above each table of the middle column, and under the last. */
  let between: Run[][] = [...center, undefined].map(() => [])

  function gapAbove(column: number, i: number) {
    const lines = column === 1 && i && center.length ? between[i] : []
    if (!lines.length) return slabGap
    return Math.max(slabGap, sum(lines.map(roomFor)) + grid + passing)
  }
  function stack(column: number, wishes: (id: string) => number) {
    let y = -Infinity
    for (const [i, { id, h }] of columns[column].entries()) {
      const least = i ? y + gapAbove(column, i) : 0
      const top = snapUp(Math.max(least, wishes(id)), topPhase)
      tops.set(id, top)
      y = top + h
    }
    return y
  }
  const packed = () => Math.max(...columns.map((_, i) => stack(i, () => 0)))
  /** Moves a column toward what it's linked to, no further down than the longest one reaches. */
  function relax(column: number, lowest: number) {
    const wishes = new Map(columns[column].map(({ id }) => {
      const others = runs.filter(({ left, right }) => (left === id) !== (right === id))
        .map(({ left, right }) => (left === id ? right : left))
      if (!others.length) return [id, tops.get(id)!]
      const wish = sum(others.map(middle)) / others.length - heights.get(id)! / 2
      const away = (top: number) => Math.abs(top - wish)
      const nearest = others.map((other) => tops.get(other)!).reduce((a, b) => (away(b) < away(a) ? b : a))
      return [id, away(nearest) <= evenWithin ? nearest : wish]
    }))
    stack(column, (id) => wishes.get(id)!)
    let limit = lowest
    for (const [i, { id, h }] of [...columns[column].entries()].toReversed()) {
      const top = Math.min(tops.get(id)!, snapDown(limit - h, topPhase))
      tops.set(id, top)
      limit = top - gapAbove(column, i)
    }
  }
  /** Lets every passing link go through the gap that is least out of its way. */
  function choosePassages() {
    const gaps = [...center.map(({ id }) => tops.get(id)! - slabGap / 2),
      ...center.slice(-1).map(({ id, h }) => tops.get(id)! + h + slabGap / 2)]
    between = gaps.map(() => [])
    for (const run of passingRuns) {
      const detours = gaps.map((y) => Math.abs(y - middle(run.left)) + Math.abs(y - middle(run.right)))
      between[detours.indexOf(Math.min(...detours))].push(run)
    }
    const height = ({ left, right }: Run) => middle(left) + middle(right)
    for (const lines of between) lines.sort((a, b) => height(a) - height(b))
  }
  packed()
  for (let pass = 0; pass < passes; pass++) {
    if (passingRuns.length) choosePassages()
    const wishes = new Map(tops)
    const lowest = packed()
    for (const [id, top] of wishes) tops.set(id, top)
    for (const column of columns.keys()) relax(column, lowest)
  }
  return { tops, lines: placeLines() }

  function placeLines() {
    const lines = new Map<number, number>()
    for (const [i, runs] of between.entries()) {
      if (!runs.length) continue
      const above = i ? tops.get(center[i - 1].id)! + center[i - 1].h : undefined
      const below = i < center.length ? tops.get(center[i].id)! : undefined
      const room = sum(runs.map(roomFor))
      // From the last line up when there is nothing above, and otherwise from the first one down.
      let y = above === undefined
        ? snapDown(below! - passing, phaseOf(1)) - room
        : snapUp(above, phaseOf(1))
      for (const run of runs) {
        y += roomFor(run)
        lines.set(run.i, y)
      }
    }
    return lines
  }
}
