/** Checks the tables and links of an ER diagram against both drawings. A page never loads these checks. */
import type { Box, Diagram, Edge, Geometry, Part, PlacedRow, Route, Row } from '../contract.js'
import { labelLine } from '../outline.js'
import { drawnRows, endWords } from '../table-words.js'
import { check, id, lines, list, number, oneOf, optional, record, text, type Rule } from './check.js'
import { content, geometryFields, keepsBreaks, point, position, routeFields } from './geometry.js'
import { erLimits, mostRows } from './limits.js'
import { paint } from './palette.js'
import { accessible, nodeFields, sceneFields, type SceneType } from './scene.js'
import { link } from './views.js'

const keyOrder = ['primary', 'foreign', 'unique'] as const
const keys = list(oneOf(...keyOrder), keyOrder.length, 1)
const orderedKeys: Rule<NonNullable<Row['keys']>> = (input, at) => {
  const read = keys(input, at)
  for (const [i, key] of read.entries())
    if (i) check(keyOrder.indexOf(key) > keyOrder.indexOf(read[i - 1]), at + '[' + i + ']')
  return read
}

const field = record({
  name: text(80),
  type: text(80),
  keys: optional(orderedKeys),
  comment: optional(text(200)),
})
const table = record({
  ...nodeFields,
  shape: oneOf('square'),
  kind: oneOf('service'),
  status: oneOf(false),
  rows: list(id, 0),
  owners: list(id, 0),
  details: list(id, 0),
  sections: optional(list(record({ kind: oneOf('fields'), rows: list(field, mostRows, 1) }), 1, 1)),
})

const cardinality = oneOf('none', 'one', 'maybe', 'any', 'some')
const relation = link({
  from: id,
  to: id,
  label: lines(80, true, erLimits.labelLines),
  ends: record({ from: cardinality, to: cardinality }),
  endWords: optional(record({ from: optional(text(40)), to: optional(text(40)) })),
  style: oneOf('solid', 'dotted'),
  weight: oneOf('normal'),
  heavy: oneOf(false),
  paint: optional(paint),
})
const sides = ['from', 'to'] as const
const erLink: Rule<Edge> = (input, at) => {
  const edge = relation(input, at)
  const { from, to } = edge.ends
  check(!!edge.endWords === (from !== 'none' || to !== 'none'), at + '.endWords')
  for (const side of sides) {
    const mark = edge.ends[side]
    const words = mark === 'none' ? undefined : endWords[mark]
    check(edge.endWords?.[side] === words, at + '.endWords.' + side)
  }
  return edge
}

const rowLines = list(text(80), 80, 1)
const placedRow = record({
  y: position,
  lines: rowLines,
  typeY: optional(position),
  type: rowLines,
})
const section = record({
  rows: list(placedRow, drawnRows, 1),
  more: optional(record({ y: position, count: number(1, mostRows) })),
})
const box = record({ ...content, ...point, sections: optional(list(section, 1, 1)) })
const words = optional(record({ ...point, lines: list(text(40), 40, 1), anchor: oneOf('start', 'end') }))
const { messages, ...path } = routeFields(erLimits)
const route = record({
  ...path,
  ends: optional(record({ from: words, to: words })),
  reads: optional(oneOf('up', 'left')),
})
const geometry = record({
  ...geometryFields(erLimits),
  boxes: list(box, erLimits.parts, 1),
  routes: list(route, erLimits.links),
})

function checkRow(row: PlacedRow, field: Row, height: number, at: string) {
  check(row.y <= height, at + '.y')
  check(keepsBreaks(row.lines, field.name), at + '.lines')
  if (row.typeY !== undefined) check(row.typeY > row.y && row.typeY <= height, at + '.typeY')
  check(row.type && field.type && keepsBreaks(row.type, field.type), at + '.type')
}

function checkSections(box: Box, part: Part, at: string) {
  const sections = part.sections ?? []
  check((box.sections?.length ?? 0) === sections.length, at)
  for (const [i, section] of (box.sections ?? []).entries()) {
    const fields = sections[i].rows
    const here = at + '[' + i + ']'
    check(section.rows.length === Math.min(fields.length, drawnRows), here + '.rows')
    for (const [j, row] of section.rows.entries())
      checkRow(row, fields[j], box.h, here + '.rows[' + j + ']')
    check((section.more?.count ?? 0) === fields.length - section.rows.length, here + '.more')
    if (section.more) check(section.more.y <= box.h, here + '.more.y')
  }
}

const maxEndDistance = 24

function checkRoute(route: Route, edge: Edge, layout: Geometry, at: string) {
  check(!route.reads || edge.label, at + '.reads')
  check(!!route.ends === !!edge.endWords, at + '.ends')
  for (const side of sides) {
    const placed = route.ends?.[side]
    const written = edge.endWords?.[side]
    const here = at + '.ends.' + side
    check(!!placed === !!written, here)
    if (!placed) continue
    const { x, y, lines } = placed
    check(written && keepsBreaks(lines, written), here + '.lines')
    check(x <= layout.width && y + (lines.length - 1) * labelLine <= layout.height, here)
    const end = side === 'from' ? route.points[0] : route.points.at(-1)!
    check(Math.hypot(x - end.x, y - end.y) <= maxEndDistance, here)
  }
}

function checkDrawings({ nodes, edges, layouts }: Diagram) {
  const parts = new Map(nodes.map((part) => [part.id, part]))
  const links = new Map(edges.map((edge) => [edge.id, edge]))
  for (const [name, layout] of Object.entries(layouts)) {
    const at = '$.layouts.' + name
    for (const [i, box] of layout.boxes.entries())
      checkSections(box, parts.get(box.id)!, at + '.boxes[' + i + '].sections')
    for (const [i, route] of layout.routes.entries())
      checkRoute(route, links.get(route.key)!, layout, at + '.routes[' + i + ']')
  }
}

/**
 * Checks a still ER diagram, including fields below the ten shown in each table.
 *
 * @throws Invalid if a table or link is malformed or either drawing disagrees with it.
 */
export const erScene: SceneType = {
  rule: record({
    ...sceneFields(erLimits, geometry, 'er', table),
    type: oneOf('er'),
    edges: list(erLink, erLimits.links),
    accessible,
  }),
  check: checkDrawings,
}
