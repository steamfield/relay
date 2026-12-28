/** Draws an ER or a class diagram: its tables or classes, groups, notes and links. */
import { endsOf, type Box, type Edge, type EndText, type Part, type Route } from '../contract.js'
import { labelLine } from '../outline.js'
import { readingArrows } from '../table-words.js'
import type { Draw } from './drawing.js'
import { escape, text } from './text.js'
import { enclosures, lettering, linked, lines, onlyName, opening, outline, plate } from './parts.js'
import { own, stroke, type Plates } from './plates.js'
import { relationEnd, relationGap, relationLine } from './relation-ends.js'
import { path } from './routes.js'
import { sectionRows } from './rows.js'
import { noteLines } from './note-lines.js'
import { tablesLegend } from './tables-legend.js'

const inset = 14
const nameLine = 20
const subtitleLine = 18

/** A table shows the store color at its edge unless the author supplies a fill. */
function table(n: Part, box: Box, plates: Plates, er: boolean) {
  const { ordinary: p, look } = plates
  const { paint, inside } = n
  const letters = lettering(p, p, true, undefined, paint)
  const lined = { ...p, stroke: own(paint?.line, p.stroke) }
  const edge = er && !paint?.fill
  const slab = edge ? p.store : paint?.fill && own(paint.fill, p.face)
  const onFace = { ink: letters.ink, muted: letters.muted, mark: own(paint?.text, p.stroke) }
  const nameEnd = box.titleY + (box.lines.length - 1) * nameLine
  return (
    `<g data-node="${escape(n.id)}" transform="translate(${box.x} ${box.y})">` +
    outline(n, box, lined, false, true, edge, slab, look) +
    linked(n, lines(box.lines, inset, box.titleY, letters.ink, 650, 15)) +
    lines(box.subtitle, inset, nameEnd + subtitleLine, letters.muted) +
    sectionRows(
      n, box, onFace, { ink: p.ink, muted: p.muted, mark: p.stroke }, er ? p.storeGround : p.tint, look.corner.row,
    ) +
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

function relation(edge: Edge, route: Route, plates: Plates) {
  const { ordinary: p, look: { link } } = plates
  const { points, ends: words = {} } = route
  const { from, to } = endsOf(edge)
  const key = escape(edge.id)
  const d = path(points, relationGap(from), relationGap(to), link.turn)
  const line = relationLine(d, edge.style, p.stroke, link)
  return {
    wire: `<g data-route="${key}">${line}</g>`,
    marks:
      `<g data-terminal="${key}">` +
      relationEnd(from, points[0], points[1], plates) +
      relationEnd(to, points.at(-1)!, points.at(-2)!, plates) +
      '</g>',
    words:
      middleText(edge, route, p) +
      [words.from, words.to].map((end) => (end ? wordsAtEnd(end, p) : '')).join(''),
  }
}

/** Draws a diagram of tables or classes. Nothing in it plays, so every step looks the same. */
export const tables: Draw = (view, frame, layout, plates) => {
  const geometry = view.layouts[layout]
  const p = plates.ordinary
  const boxes = new Map(geometry.boxes.map((box) => [box.id, box]))
  const edges = new Map(view.edges.map((edge) => [edge.id, edge]))
  const relations = geometry.routes.map((route) => relation(edges.get(route.key)!, route, plates))
  const all = (kind: 'wire' | 'marks' | 'words') => relations.map((drawn) => drawn[kind]).join('')
  const grounds = enclosures(view, layout, p, plates.look) + noteLines(view.nodes, boxes, p.stroke, plates.look)
  const parts = view.nodes.map((n) => {
    const box = boxes.get(n.id)!
    // A note and a lollipop have no rows and look the way they do in a flowchart.
    const isSmall = n.shape === 'note' || n.shape === 'round'
    return isSmall ? plate(n, box, frame.facts, plates, onlyName(n, box), true) : table(n, box, plates, view.type === 'er')
  }).join('')
  return {
    markup: grounds + all('wire') + all('words') + parts + all('marks'),
    height: geometry.height,
    legend: (left, top, width) => tablesLegend(view, layout, plates, left, top, width),
  }
}
