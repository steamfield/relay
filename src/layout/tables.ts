/** Draws tables in up to three columns, with the links in the gaps between them. */
import type { Box, Geometry, Route, View } from '../contract.js'
import { noteGap, placeAtState, type WidePlan } from './attached.js'
import { addWords, belowLine, linkText, widestWords, wholeWords, wordInset, wordsOf, writeLabel } from './end-words.js'
import { addLabels, frame, requireLabels } from './link-texts.js'
import { wrapBeside } from './measure.mjs'
import type { MeasuredView, TextSize } from './own-group.js'
import { measureTable, naturalTableWidth, tableWidth } from './rows.js'
import { columnGap, gapBeside, routeThrough, type ColumnPlace } from './table-gaps.js'
import { placePorts, portHeight, type Joined, type TextUnder } from './table-ports.js'
import { orderColumns, placeStacks, snapUp, type Run } from './table-stacks.js'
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
const readsAtStart = (view: MeasuredView, { i, left }: Run): Route['reads'] =>
  view.type === 'er' && view.edges[i].from !== left ? 'left' : undefined

/** A lollipop meets its only link on the side of the column facing that link. */
function lollipopAt(box: Box, { x, w }: ColumnPlace, y: number, h: number, joined: Joined[]): Box {
  const link = joined.find(({ run }) => run.left === box.id || run.right === box.id)
  if (!link) return { ...box, x, y }
  const starts = link.run.left === box.id
  const atRight = starts || link.run.columns[0] === link.run.columns[1]
  const port = starts ? link.start : link.end
  const top = Math.min(y + h - box.h, Math.max(y, port.y - box.h / 2))
  return { ...box, x: atRight ? x + w - box.w : x, y: top }
}

/** Draws the columns once, with the text of some links under them where they leave their table. */
function drawColumns(
  view: MeasuredView,
  order: Slab[][],
  own: Map<string, Box>,
  runs: Run[],
  under: Map<number, TextSize>,
  isTight: boolean,
  notes: WidePlan,
) {
  const rises: TextUnder = new Map([...under].map(([i, { rise }]) => [i, rise]))
  const heights = new Map([...own].map(([id, { h }]) => [id, Math.max(h, portHeight(id, runs, rises))]))
  // Keep the ports on their grid even when a stack of notes stands above the class.
  const above = new Map([...notes.stacks].map(([id, stack]) => [id, snapUp(stack.h + noteGap, 0)]))
  const columns = order.map((column) => column.map(({ id }) => ({ id, h: heights.get(id)! + (above.get(id) ?? 0) })))
  const stacks = placeStacks(columns, runs)
  for (const [id, offset] of above) stacks.tops.set(id, stacks.tops.get(id)! + offset)
  const joined = placePorts(runs, stacks, heights, rises)
  const gaps = columns.map((_, i) =>
    gapBeside(i, joined, view.edges, under, { isLast: i === columns.length - 1, isTight }))
  const places: ColumnPlace[] = []
  let x = 0
  for (const [i, column] of columns.entries()) {
    const w = Math.max(...column.map(({ id }) => own.get(id)!.w))
    places.push({ x, w })
    x += w + gaps[i].w
  }
  const columnOf = new Map(columns.flatMap((column, i) => column.map(({ id }) => [id, i] as const)))
  const boxes = view.nodes.flatMap(({ id, shape }): Box[] => {
    const place = places[columnOf.get(id)!]
    const y = stacks.tops.get(id)!
    const box = own.get(id)!
    const h = heights.get(id)!
    if (shape === 'round') return [lollipopAt(box, place, y, h, joined)]
    const placed = { ...box, x: place.x, y, h, detailY: h }
    const stack = notes.stacks.get(id)
    return stack ? [placed, ...placeAtState(stack, placed, 'LR')] : [placed]
  })
  const routes = joined.map((link) => routeThrough(link, view.edges[link.run.i], places, gaps))
  addWords(view, routes)
  for (const { run, start } of joined) {
    const text = under.get(run.i)
    if (!text) continue
    const { x, w } = places[run.columns[0]]
    const at = { x: x + w + wordInset + text.w / 2, y: start.y + belowLine }
    writeLabel(routes[run.i], at, text, readsAtStart(view, run))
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
export function drawTables(view: MeasuredView, columns: Slab[][], width: number, notes: WidePlan): Omit<Geometry, 'solves'> {
  const own = measureColumns(view, columns)
  const runs = runsOf(view, columns)
  const order = orderColumns(columns, runs)
  const under = new Map<number, TextSize>()
  let isTight = false
  for (;;) {
    const geometry = drawColumns(view, order, own, runs, under, isTight, notes)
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
      under.set(i, linkText(edge, readsAtStart(view, runs[i]), lines))
    }
  }
}

/** Joins neighboring classes in a folded row or directly above one another. */
function straight(from: Box, to: Box) {
  if (from.x === to.x) {
    const x = from.x + from.w / 2
    return [{ x, y: from.y < to.y ? from.y + from.h : from.y }, { x, y: to.y < from.y ? to.y + to.h : to.y }]
  }
  const y = from.y + Math.min(from.h, to.h) / 2
  return [{ x: from.x < to.x ? from.x + from.w : from.x, y }, { x: to.x < from.x ? to.x + to.w : to.x, y }]
}

/**
 * Draws a chain that folds into rows of three with no bends or crossings.
 * @throws {LayoutError} When a label needs more room than the gap between rows or columns.
 */
export function drawFold(view: MeasuredView, columns: Map<string, number>): Omit<Geometry, 'solves'> {
  const boxes: Box[] = []
  const rowGap = 92
  let y = 0
  for (let i = 0; i < view.nodes.length; i += mostColumns) {
    const row = view.nodes.slice(i, i + mostColumns).map((node) => {
      const x = columns.get(node.id)! * (tableWidth + columnGap)
      return { ...measureTable(node, tableWidth), x, y }
    })
    boxes.push(...row)
    y += Math.max(...row.map((box) => box.h)) + rowGap
  }
  const byId = new Map(boxes.map((box) => [box.id, box]))
  const routes = view.edges.map(({ id, from, to }) => ({
    key: id, points: straight(byId.get(from)!, byId.get(to)!), label: null, distances: [],
  }))
  const geometry = { boxes, groups: [], routes, width: 0, height: 0 }
  addWords(view, routes)
  requireLabels(view, geometry)
  frame(view, geometry, margin)
  return geometry
}
