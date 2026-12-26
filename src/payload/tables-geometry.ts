/** Checks the rows and link ends in both drawings of an ER or class diagram. */
import type { Box, Diagram, Edge, EndText, Geometry, Part, PlacedRow, Point, Route, Row } from '../contract.js'
import { labelLine } from '../outline.js'
import { drawnRows, fewestMethods } from '../table-words.js'
import { check, list, number, oneOf, optional, record, text, type Rule } from './check.js'
import { content, geometryFields, keepsBreaks, point, position, routeFields } from './geometry.js'
import { classLimits, erLimits, mostRows } from '../limits.js'

const rowLines = list(text(80), 80, 1)
const placedRow = record({
  y: position,
  lines: rowLines,
  typeY: optional(position),
  type: optional(rowLines),
})
const section = record({
  plate: optional(record({ y: position, h: position })),
  rows: list(placedRow, drawnRows, 1),
  more: optional(record({ y: position, count: number(1, mostRows) })),
})
const words = optional(record({ ...point, lines: list(text(40), 40, 1), anchor: oneOf('start', 'end') }))

/** Checks the fields each drawing can carry, including reading arrows only for ER diagrams. */
export function tableGeometry(type: 'er' | 'class'): Rule<Geometry> {
  const limits = type === 'er' ? erLimits : classLimits
  const { messages, ...path } = routeFields(limits)
  const route = record({
    ...path,
    ends: optional(record({ from: words, to: words })),
    ...(type === 'er' && { reads: optional(oneOf('up', 'left')) }),
  })
  const box = record({ ...content, ...point, sections: optional(list(section, type === 'er' ? 1 : 2, 1)) })
  return record({
    ...geometryFields(limits),
    boxes: list(box, limits.parts, 1),
    routes: list(route, limits.links),
  })
}

/** From one line of a wrapped name or type to the next. */
const rowLine = 18
const nameLine = 20
const lastLine = (y: number, lines: string[]) => y + (lines.length - 1) * rowLine

/** @returns The lowest baseline of the row, which the next one has to be below. */
function checkRow(row: PlacedRow, field: Row, above: number, at: string) {
  const { y, lines, typeY, type } = row
  check(y > above, at + '.y')
  check(keepsBreaks(lines, field.name), at + '.lines')
  const nameEnd = lastLine(y, lines)
  if (!field.type) {
    check(!type, at + '.type')
    check(typeY === undefined, at + '.typeY')
    return nameEnd
  }
  check(type && keepsBreaks(type, field.type), at + '.type')
  if (typeY !== undefined) check(typeY > nameEnd, at + '.typeY')
  return Math.max(nameEnd, lastLine(typeY ?? y, type))
}

function checkSections(box: Box, part: Part, at: string) {
  const sections = part.sections ?? []
  check((box.sections?.length ?? 0) === sections.length, at)
  let remaining = drawnRows
  let lowest = box.titleY + (box.lines.length - 1) * nameLine + box.subtitle.length * rowLine
  for (const [i, { rows, more, plate }] of (box.sections ?? []).entries()) {
    const { kind, rows: written } = sections[i]
    const here = at + '[' + i + ']'
    const reserved = Math.min(fewestMethods, sections[i + 1]?.rows.length ?? 0)
    check(rows.length === Math.min(written.length, remaining - reserved), here + '.rows')
    remaining -= rows.length
    check(!!plate === (kind === 'methods'), here + '.plate')
    if (plate) {
      check(plate.y > lowest && plate.y + plate.h <= box.h, here + '.plate')
      lowest = plate.y
    }
    for (const [j, row] of rows.entries()) lowest = checkRow(row, written[j], lowest, here + '.rows[' + j + ']')
    const bottom = plate ? plate.y + plate.h : box.h
    check(lowest <= bottom, here + '.rows')
    check((more?.count ?? 0) === written.length - rows.length, here + '.more')
    if (more) {
      check(more.y > lowest && more.y <= bottom, here + '.more.y')
      lowest = more.y
    }
  }
}

const maxEndDistance = 24
const lowestLine = ({ y, lines }: EndText) => y + (lines.length - 1) * labelLine

/** Words keep off the table their link ends on: beside it and running away from it, or above or below it. */
function isBeside(words: EndText, { x, y, w, h }: Box) {
  const beside = words.anchor === 'start' ? words.x >= x + w : words.x <= x
  return beside || lowestLine(words) <= y || words.y >= y + h
}

/** A table or class with the notes that belong to it, in one drawing. */
interface Place {
  box: Box
  notes: Box[]
}

/**
 * On a phone the notes of a class are under it, and the words of a link that leaves there start under the notes.
 *
 * @returns Where the words have to be near.
 */
function startsOf(end: Point, place?: Place): Point[] {
  if (!place) return [end]
  const { box, notes } = place
  const under = notes.filter((note) => note.y >= box.y + box.h).map((note) => note.y + note.h)
  return under.length && end.y >= box.y + box.h ? [end, { x: end.x, y: Math.max(...under) }] : [end]
}

const isOn = (words: EndText, { x, y, w, h }: Box) =>
  words.x > x && words.x < x + w && lowestLine(words) > y && words.y < y + h

/** Whether a link goes up or left anywhere, so an arrow that says so can be beside its text. */
const goes = (points: Point[], way: NonNullable<Route['reads']>) => points.some((point, i) =>
  i > 0 && (way === 'up' ? point.y < points[i - 1].y : point.x < points[i - 1].x))

function checkRoute(route: Route, edge: Edge, layout: Geometry, places: Map<string, Place>, at: string) {
  check(!route.reads || (edge.label && goes(route.points, route.reads)), at + '.reads')
  check(!!route.ends === !!edge.endWords, at + '.ends')
  for (const side of ['from', 'to'] as const) {
    const placed = route.ends?.[side]
    const written = edge.endWords?.[side]
    const here = at + '.ends.' + side
    check(!!placed === !!written, here)
    if (!placed) continue
    check(written && keepsBreaks(placed.lines, written), here + '.lines')
    const lowest = lowestLine(placed)
    check(placed.x <= layout.width && lowest <= layout.height, here)
    const end = side === 'from' ? route.points[0] : route.points.at(-1)!
    // A link can also end on a group.
    const place = places.get(edge[side])
    check(startsOf(end, place).some(({ x, y }) =>
      [placed.y, lowest].some((line) => Math.hypot(placed.x - x, line - y) <= maxEndDistance)), here)
    check(!place || (isBeside(placed, place.box) && !place.notes.some((note) => isOn(placed, note))), here)
  }
}

/**
 * Checks that both drawings show the same rows and link text as the diagram.
 *
 * @throws Invalid if a drawing disagrees with the diagram.
 */
export function checkDrawings({ nodes, edges, layouts }: Diagram) {
  const parts = new Map(nodes.map((part) => [part.id, part]))
  const links = new Map(edges.map((edge) => [edge.id, edge]))
  for (const [name, layout] of Object.entries(layouts)) {
    const at = '$.layouts.' + name
    const notes = Map.groupBy(layout.boxes, ({ id }) => parts.get(id)!.attached)
    const places = new Map(layout.boxes.map((box) => [box.id, { box, notes: notes.get(box.id) ?? [] }]))
    for (const [i, box] of layout.boxes.entries())
      checkSections(box, parts.get(box.id)!, at + '.boxes[' + i + '].sections')
    for (const [i, route] of layout.routes.entries())
      checkRoute(route, links.get(route.key)!, layout, places, at + '.routes[' + i + ']')
  }
}
