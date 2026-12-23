/** Draws an ER diagram: its tables, groups and links. */
import { endsOf, type Box, type Edge, type EndText, type Part, type Route } from '../contract.js'
import { labelLine } from '../outline.js'
import { readingArrows } from '../table-words.js'
import type { Draw } from './drawing.js'
import { enclosures } from './grounds.js'
import { escape, text } from './ink.js'
import { lettering, lines, opening, outline } from './parts.js'
import { own, stroke, type Plates } from './plates.js'
import { relationEnd, relationGap, relationLine } from './relation-ends.js'
import { path } from './routes.js'
import { sectionRows } from './rows.js'
import { tablesLegend } from './tables-legend.js'

const inset = 14
const nameLine = 20
const subtitleLine = 18

/** A plain part with its name above its rows. Only an author gives it a color. */
function table(n: Part, box: Box, p: Plates['ordinary']) {
  const { paint, inside } = n
  const letters = lettering(p, p, true, undefined, paint)
  const lined = { ...p, stroke: own(paint?.line, p.stroke) }
  const slab = paint?.fill && own(paint.fill, p.face)
  const nameEnd = box.titleY + (box.lines.length - 1) * nameLine
  return (
    `<g data-node="${escape(n.id)}" transform="translate(${box.x} ${box.y})">` +
    outline(n, box, lined, false, true, false, slab) +
    lines(box.lines, inset, box.titleY, letters.ink, 650, 15) +
    lines(box.subtitle, inset, nameEnd + subtitleLine, letters.muted) +
    sectionRows(n, box, { ink: letters.ink, muted: letters.muted, mark: own(paint?.text, p.stroke) }) +
    (inside ? opening(inside, box.w, box.h, inset, letters.action) : '') +
    '</g>'
  )
}

function wordsAtEnd({ x, y, lines: words, anchor }: EndText, p: Plates['ordinary']) {
  return words
    .map((line, i) => text(line, x, y + i * labelLine, p.heading, 400, 12, `text-anchor="${anchor}"`))
    .join('')
}

/** The author's words, with an arrow after them when they don't read down or to the right. */
function middleText({ label: written }: Edge, { label, reads }: Route, p: Plates['ordinary']) {
  if (!label) return ''
  const words = [...(label.lines ?? [written])]
  if (reads) words.push(words.pop() + ' ' + readingArrows[reads])
  // Any thinner, and the line shows through the spaces between the words.
  const paper = `paint-order="stroke" ${stroke(p.paper)} stroke-width="5" stroke-linejoin="round"`
  return words
    .map((line, i) => text(line, label.x, label.y + i * labelLine, p.muted, 600, 12, `text-anchor="middle" ${paper}`))
    .join('')
}

function relation(edge: Edge, route: Route, p: Plates['ordinary']) {
  const { points, ends: words = {} } = route
  const { from, to } = endsOf(edge)
  const key = escape(edge.id)
  const line = relationLine(path(points, relationGap(from), relationGap(to)), edge.style, p.stroke)
  return {
    wire: `<g data-route="${key}">${line}</g>`,
    marks:
      `<g data-terminal="${key}">` +
      relationEnd(from, points[0], points[1], p.stroke, p.paper) +
      relationEnd(to, points.at(-1)!, points.at(-2)!, p.stroke, p.paper) +
      '</g>',
    words:
      middleText(edge, route, p) +
      [words.from, words.to].map((end) => (end ? wordsAtEnd(end, p) : '')).join(''),
  }
}

/** Draws a diagram of tables. Nothing in it plays, so every step looks the same. */
export const tables: Draw = (view, _frame, layout, plates) => {
  const geometry = view.layouts[layout]
  const p = plates.ordinary
  const boxes = new Map(geometry.boxes.map((box) => [box.id, box]))
  const edges = new Map(view.edges.map((edge) => [edge.id, edge]))
  const relations = geometry.routes.map((route) => relation(edges.get(route.key)!, route, p))
  const all = (kind: 'wire' | 'marks' | 'words') => relations.map((drawn) => drawn[kind]).join('')
  const parts = view.nodes.map((n) => table(n, boxes.get(n.id)!, p)).join('')
  return {
    markup: enclosures(view, layout, p) + all('wire') + all('words') + parts + all('marks'),
    height: geometry.height,
    legend: (left, top, width) => tablesLegend(view, layout, plates, left, top, width),
  }
}
