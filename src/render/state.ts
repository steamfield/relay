/** Draws a state diagram: its states, marks, composite states, notes and links. */
import type { Box, Part } from '../contract.js'
import { enclosures, type Draw } from './drawing.js'
import { escape } from './ink.js'
import { lettering, linked, lines, opening, outline, plate } from './parts.js'
import { own, type Plates } from './plates.js'
import { routes } from './routes.js'
import { stateLegend } from './state-legend.js'
import { drawMark } from './state-marks.js'
import { noteLines } from './state-notes.js'

const inset = 16
const nameLine = 20
const subtitleLine = 18

/** Colors and dashes come from a flowchart's part. A state has its own corners and margin, and no icon. */
function state(n: Part, box: Box, p: Plates['ordinary'], still: boolean) {
  const { paint, inside, outside } = n
  const letters = lettering(p, p, still, undefined, paint)
  const lined = { ...p, stroke: own(paint?.line, p.stroke) }
  const slab = paint?.fill && own(paint.fill, p.face)
  const nameEnd = box.titleY + (box.lines.length - 1) * nameLine
  return (
    outline(n, box, lined, false, still, !still, slab) +
    linked(n, lines(box.lines, inset, box.titleY, outside ? letters.muted : letters.ink, 650, 15)) +
    lines(box.subtitle, inset, nameEnd + subtitleLine, letters.muted) +
    (inside ? opening(inside, box.w, box.h, inset, letters.action) : '')
  )
}

function part(n: Part, box: Box, p: Plates['ordinary'], still: boolean) {
  const body = n.mark ? drawMark(n.mark, { ...box, x: 0, y: 0 }, p) : state(n, box, p, still)
  return `<g data-node="${escape(n.id)}" transform="translate(${box.x} ${box.y})">${body}</g>`
}

/** Draws every state plain, because nothing is current in a still. */
export const states: Draw = (view, frame, layout, plates) => {
  const geometry = view.layouts[layout]
  const p = plates.ordinary
  const still = !view.story
  const boxes = new Map(geometry.boxes.map((box) => [box.id, box]))
  const links = routes(view, geometry.routes, frame, p)
  const parts = view.nodes.map((n) => {
    const box = boxes.get(n.id)!
    return n.shape === 'note' ? plate(n, box, frame.facts, plates, false, still) : part(n, box, p, still)
  }).join('')
  const dotted = noteLines(view.nodes, boxes, still ? p.stroke : p.line)
  return {
    markup: enclosures(view, layout, p) + dotted + links.wires + links.labels + parts + links.marks,
    height: geometry.height,
    legend: (left, top, width) => stateLegend(view, plates, left, top, width),
  }
}
