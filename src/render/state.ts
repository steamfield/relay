/** Draws a state diagram: its states, marks, composite states, notes and links. */
import type { Box, Part } from '../contract.js'
import { whereabouts } from '../story/states.js'
import type { Draw } from './drawing.js'
import { escape } from './text.js'
import { enclosures } from './grounds.js'
import { lettering, linked, lines, opening, outline, plate } from './parts.js'
import { own, stroke, type Plates } from './plates.js'
import { routes } from './routes.js'
import { stateLegend } from './state-legend.js'
import { drawMark } from './state-marks.js'
import { noteLines } from './note-lines.js'
import {
  arrivals, currentHeadings, currentInk, currentLine, currentOutline, nowInHeading, nowInState, seats,
} from './state-now.js'

const inset = 16
const nameLine = 20
const subtitleLine = 18

/** Colors and dashes come from a flowchart's part. A state has its own corners and margin, and no icon. */
function state(n: Part, box: Box, p: Plates['ordinary'], still: boolean, now: boolean) {
  const { paint, inside, outside } = n
  const printed = now && paint?.fill && currentInk(paint.fill, paint, p.ink)
  const letters = printed ? { ink: printed, muted: printed, action: printed } : lettering(p, p, still, undefined, paint)
  const lined = { ...p, stroke: own(paint?.line, p.stroke) }
  const slab = paint?.fill && own(paint.fill, p.face)
  const nameEnd = box.titleY + (box.lines.length - 1) * nameLine
  const face = slab ?? (outside ? p.outside : p.face)
  return (
    (now ? currentOutline(n, box, face, p.action) : outline(n, box, lined, false, still, !still, slab)) +
    linked(n, lines(box.lines, inset, box.titleY, outside ? letters.muted : letters.ink, 650, 15)) +
    lines(box.subtitle, inset, nameEnd + subtitleLine, letters.muted) +
    (inside ? opening(inside, box.w, box.h, inset, letters.action) : '') +
    (now ? nowInState(box, letters.action) : '')
  )
}

/** Draws everything where it is at one instant. In a still nothing is current. */
export const states: Draw = (view, frame, layout, plates) => {
  const geometry = view.layouts[layout]
  const p = plates.ordinary
  const still = !view.story
  const at = whereabouts(view, frame)
  const boxes = new Map(geometry.boxes.map((box) => [box.id, box]))
  const joins = new Map(at.joins.map((join) => [join.id, join]))
  const passed = new Set(view.edges.filter(({ id }) => at.taken.includes(id)).map(({ from }) => from))
  const headings = currentHeadings(view, at)

  function markup(n: Part, box: Box) {
    const now = at.now.includes(n.id)
    if (!n.mark) return state(n, box, p, still, now)
    const join = joins.get(n.id)
    const blue = now || join || (n.mark === 'start' && passed.has(n.id))
    return drawMark(n.mark, { ...box, x: 0, y: 0 }, p, blue ? p.action : p.stroke) +
      (join ? arrivals(box, join, p.action) : '')
  }
  const parts = view.nodes.map((n) => {
    const box = boxes.get(n.id)!
    if (n.shape === 'note') return plate(n, box, frame.facts, plates, false, still)
    return `<g data-node="${escape(n.id)}" transform="translate(${box.x} ${box.y})">${markup(n, box)}</g>`
  }).join('')
  const grounds = enclosures(view, layout, p, (area) => at.now.includes(area.id) ? {
    line: `${stroke(p.action)} stroke-width="${currentLine}"`,
    word: headings.has(area.id) ? nowInHeading(area, p.action) : '',
  } : undefined)
  const links = routes(view, geometry.routes, frame, p, seats(view, boxes, at.now))
  const dotted = noteLines(view.nodes, boxes, still ? p.stroke : p.line)
  return {
    markup: grounds + dotted + links.wires + links.labels + parts + links.marks,
    height: geometry.height,
    legend: (left, top, width) => stateLegend(view, plates, left, top, width),
  }
}
