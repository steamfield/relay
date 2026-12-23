/** Draws a state diagram: its states, marks, composite states and links. */
import type { Box, Part } from '../contract.js'
import { enclosures, type Draw } from './drawing.js'
import { escape, text } from './ink.js'
import { fill, stroke, type Plates } from './plates.js'
import { routes } from './routes.js'
import { stateLegend } from './state-legend.js'
import { drawMark } from './state-marks.js'

const nameLeft = 16
const nameLine = 20
const subtitleLine = 18

function state({ w, h, titleY, lines, subtitle }: Box, p: Plates['ordinary']) {
  const outline =
    `<rect class="face" width="${w}" height="${h}" rx="14" ${fill(p.face)} ${stroke(p.stroke)} stroke-width="1.25"/>`
  const name = lines.map((line, i) => text(line, nameLeft, titleY + i * nameLine, p.ink, 650, 15))
  const nameEnd = titleY + (lines.length - 1) * nameLine
  const under = subtitle.map((line, i) => text(line, nameLeft, nameEnd + (i + 1) * subtitleLine, p.muted))
  return [outline, ...name, ...under].join('')
}

function part({ id, mark }: Part, box: Box, p: Plates['ordinary']) {
  const body = mark ? drawMark(mark, { ...box, x: 0, y: 0 }, p) : state(box, p)
  return `<g data-node="${escape(id)}" transform="translate(${box.x} ${box.y})">${body}</g>`
}

/** Draws every state plain, because nothing is current in a still. */
export const states: Draw = (view, frame, layout, plates) => {
  const geometry = view.layouts[layout]
  const p = plates.ordinary
  const boxes = new Map(geometry.boxes.map((box) => [box.id, box]))
  const links = routes(view, geometry.routes, frame, p)
  const parts = view.nodes.map((node) => part(node, boxes.get(node.id)!, p)).join('')
  return {
    markup: enclosures(view, layout, p) + links.wires + links.labels + parts + links.marks,
    height: geometry.height,
    legend: (left, top, width) => stateLegend(view, plates, left, top, width),
  }
}
