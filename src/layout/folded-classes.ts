/** Draws a chain of classes folded into rows of three, with a straight link between every two neighbors. */
import type { Box, Geometry } from '../contract.js'
import { addWords } from './end-words.js'
import { frame, requireLabels } from './link-texts.js'
import type { MeasuredView } from './own-group.js'
import { measureTable, tableWidth } from './rows.js'
import { columnGap } from './table-gaps.js'
import { mostColumns } from './three-columns.js'

/** Around the drawing, and between two rows. */
const [margin, rowGap] = [14, 92]

/**
 * Folds a chain of classes back at the end of each row when that keeps every relation between neighbors.
 * The first row runs toward the left, so the next row reads to the right under it.
 */
export function foldedColumns({ nodes, edges }: MeasuredView): Map<string, number> | undefined {
  if (nodes.length <= mostColumns || edges.length < nodes.length - 1) return
  if (nodes.some(({ shape }) => shape !== 'square')) return
  const index = new Map(nodes.map(({ id }, i) => [id, i]))
  const column = (i: number) => Math.floor(i / mostColumns) % 2 ? i % mostColumns : mostColumns - 1 - i % mostColumns
  const pairs = new Set<string>()
  for (const { from, to } of edges) {
    const [a, b] = [index.get(from)!, index.get(to)!].sort((a, b) => a - b)
    const pair = a + ',' + b
    if (a === b || pairs.has(pair)) return
    if (b > a + 1 && (column(a) !== column(b) || b - a >= 2 * mostColumns)) return
    pairs.add(pair)
  }
  for (let i = 1; i < nodes.length; i++) if (!pairs.has((i - 1) + ',' + i)) return
  return new Map(nodes.map(({ id }, i) => [id, column(i)]))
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
