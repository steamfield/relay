/** Draws tables in up to three columns, with the links in the gaps between them. */
import type { Box, Geometry, Route, View } from '../contract.js'
import { addWords, belowLine, linkText, widestWords, wholeWords, wordInset, wordsOf, writeLabel } from './end-words.js'
import { addLabels, frame } from './link-texts.js'
import { wrapBeside } from './measure.mjs'
import type { MeasuredEdge, MeasuredView, TextSize } from './own-group.js'
import { measureTable, naturalTableWidth, tableWidth } from './rows.js'
import { gapBeside, routeThrough, type ColumnPlace } from './table-gaps.js'
import { placePorts, portHeight, type TextUnder } from './table-ports.js'
import { orderColumns, placeStacks, type Run } from './table-stacks.js'
import { mostColumns, type Slab } from './three-columns.js'

/** From the edge of the drawing to what is in it, and what that can shrink to on a narrow page. */
const [margin, leastMargin] = [14, 4]
/** How wide a line of a link's text can be when it stands at a table. */
const besideTable = 80

/** Gives every link the measured words at its ends. */
export const withWords = (view: View): MeasuredView =>
  ({ ...view, edges: view.edges.map((edge) => ({ ...edge, words: wordsOf(edge) })) })

function runsOf({ edges }: MeasuredView, columns: Slab[][]): Run[] {
  const columnOf = new Map(columns.flatMap((column, i) => column.map(({ id }) => [id, i] as const)))
  return edges.map((edge, i) => {
    const { from, to, label } = edge
    const [a, b] = [columnOf.get(from)!, columnOf.get(to)!]
    const [left, right] = a <= b ? [from, to] : [to, from]
    return {
      i, left, right,
      columns: [Math.min(a, b), Math.max(a, b)],
      ...(label && { rise: linkText(edge, undefined).rise }),
    }
  })
}

/** Which way a link reads where it leaves the table on its left. */
const readsAtStart = (edge: MeasuredEdge, { left }: Run): Route['reads'] => (edge.from === left ? undefined : 'left')

/** Draws the columns once, with the text of some links under them where they leave their table. */
function drawColumns(
  view: MeasuredView,
  order: Slab[][],
  own: Map<string, Box>,
  runs: Run[],
  under: Map<number, TextSize>,
  isTight: boolean,
) {
  const rises: TextUnder = new Map([...under].map(([i, { rise }]) => [i, rise]))
  const heights = new Map([...own].map(([id, { h }]) => [id, Math.max(h, portHeight(id, runs, rises))]))
  const columns = order.map((column) => column.map(({ id }) => ({ id, h: heights.get(id)! })))
  const stacks = placeStacks(columns, runs)
  const joined = placePorts(runs, stacks, heights, rises)
  const gaps = columns.map((_, i) =>
    gapBeside(i, joined, view.edges, under, { isLast: i === columns.length - 1, isTight }))
  const places: ColumnPlace[] = []
  let x = 0
  for (const [i, [{ id }]] of columns.entries()) {
    const { w } = own.get(id)!
    places.push({ x, w })
    x += w + gaps[i].w
  }
  const columnOf = new Map(columns.flatMap((column, i) => column.map(({ id }) => [id, i] as const)))
  const boxes = view.nodes.map(({ id }): Box => {
    const h = heights.get(id)!
    return { ...own.get(id)!, x: places[columnOf.get(id)!].x, y: stacks.tops.get(id)!, h, detailY: h }
  })
  const routes = joined.map((link) => routeThrough(link, view.edges[link.run.i], places, gaps))
  addWords(view, routes)
  for (const { run, start } of joined) {
    const text = under.get(run.i)
    if (!text) continue
    const { x, w } = places[run.columns[0]]
    const at = { x: x + w + wordInset + text.w / 2, y: start.y + belowLine }
    writeLabel(routes[run.i], at, text, readsAtStart(view.edges[run.i], run))
  }
  return { width: x, height: 0, boxes, groups: [], routes }
}

/** The widths of the tables: all the same in three columns, and wide enough for their rows in fewer. */
function measureColumns(view: View, columns: Slab[][]) {
  const nodes = new Map(view.nodes.map((node) => [node.id, node]))
  return new Map(columns.flatMap((column) => {
    const parts = column.map(({ id }) => nodes.get(id)!)
    const w = columns.length === mostColumns ? tableWidth : Math.max(...parts.map(naturalTableWidth))
    return parts.map((part) => [part.id, measureTable(part, w)] as const)
  }))
}

/** What stands in the columns, before links make it higher. */
export const slabsOf = ({ nodes }: View): Slab[] =>
  nodes.map((node) => ({ id: node.id, h: measureTable(node, tableWidth).h }))

/**
 * Draws tables that already have their columns. Text without a free place on its link goes under it at the table on
 * the left, which gets higher for it, so this always finds a drawing. It can be wider than the page.
 */
export function drawTables(view: MeasuredView, columns: Slab[][], width: number): Omit<Geometry, 'solves'> {
  const own = measureColumns(view, columns)
  const runs = runsOf(view, columns)
  const order = orderColumns(columns, runs)
  const under = new Map<number, TextSize>()
  let isTight = false
  for (;;) {
    const geometry = drawColumns(view, order, own, runs, under, isTight)
    if (!isTight && geometry.width + 2 * leastMargin > width) {
      isTight = true
      continue
    }
    const missing = new Set(addLabels(view, geometry))
    if (!missing.size) {
      const inner = geometry.width
      frame(view, geometry, Math.max(leastMargin, Math.min(margin, Math.floor((width - inner) / 2))))
      return geometry
    }
    for (const [i, edge] of view.edges.entries()) {
      if (!missing.has(edge)) continue
      const lines = wrapBeside(edge.label, wholeWords([edge], besideTable, widestWords))
      under.set(i, linkText(edge, readsAtStart(edge, runs[i]), lines))
    }
  }
}
