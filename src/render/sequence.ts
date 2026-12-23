/** Draws the participants and the messages between their lifelines in a sequence. */
import { endsOf, oneLine } from '../contract.js'
import type { Box, Diagram, Edge, Geometry, Moment, Part, Route } from '../contract.js'
import { messageLine, sheet } from '../outline.js'
import { sample } from '../story/sample.js'
import { gap, messageHead } from './ends.js'
import { glyphs } from './glyphs.js'
import { escape, text } from './ink.js'
import { job, offset, plate } from './parts.js'
import { fill, stroke, type Plates } from './plates.js'
import { deferred, path } from './routes.js'

function smallOutline(n: Part, { w, h }: Box, plates: Plates) {
  const p = n.kind === 'gateway' ? plates.plate : plates.ordinary
  const dash = n.outside ? ' stroke-dasharray="5 4"' : ''
  const line = `${stroke(n.outside ? p.muted : p.stroke)} stroke-width="1.25"${dash}`
  const face = n.outside ? p.outside : p.face
  const color = job(n)
  const drum = n.shape === 'cylinder'
  const tag = drum ? 'path' : 'rect'
  const back = n.shape === 'stacked' ? 2 * sheet : 0
  const shape = drum
    ? `d="M0 6C0 -2 ${w} -2 ${w} 6V${h - 6}c0 8 -${w} 8 -${w} 0Z"`
    : `width="${w - back}" height="${h - back}" rx="4"`
  const front = color
    ? offset(tag, shape, 5, plates.ordinary[color], face, line, true)
    : `<${tag} class="face" ${shape} ${fill(face)} ${line}/>`
  if (drum) return front + `<path d="M0 6c0 8 ${w} 8 ${w} 0" fill="none" ${line}/>`
  if (!back) return front
  const behind = [back, sheet].map((x) =>
    `<rect x="${x}" y="${back - x}" ${shape} ${fill(face)} ${line}/>`,
  )
  return behind.join('') + `<g transform="translate(0 ${back})">${front}</g>`
}

function small(n: Part, box: Box, plates: Plates) {
  const { x, y, lines, titleY, h } = box
  const p = n.kind === 'gateway' ? plates.plate : plates.ordinary
  // Layout drops the first baseline to 36 px when the icon needs a row of its own.
  const beside = n.kind !== 'service' && titleY < 36
  let body = smallOutline(n, box, plates)
  if (n.kind !== 'service') {
    const top = beside && lines.length === 1 ? h / 2 - 7 : 7
    body +=
      `<path transform="translate(8 ${top}) scale(.85)" d="${glyphs[n.kind]}" fill="none" ` +
      `${stroke(p.ink)} stroke-width="1.7" stroke-linejoin="round" stroke-linecap="round"/>`
  }
  for (const [i, line] of lines.entries())
    body += text(line, beside ? 27 : 9, titleY + i * messageLine, n.outside ? p.muted : p.ink, 650)
  return `<g data-node="${escape(n.id)}" data-state="idle" transform="translate(${x} ${y})">${body}</g>`
}

function participants(view: Diagram, geometry: Geometry, moment: Moment, plates: Plates) {
  const { names, repeat } = geometry.sequence!
  const facts = moment?.facts ?? sample(view, 0).facts
  const boxes = new Map(geometry.boxes.map((b) => [b.id, b]))
  const row = view.nodes
    .map((n) => {
      const box = boxes.get(n.id)!
      return names ? small(n, box, plates) : plate(n, box, facts, plates, false, false)
    })
    .join('')
  if (repeat === undefined) return row
  const dy = repeat - Math.min(...geometry.boxes.map((b) => b.y))
  const copy = row.replace(/ data-node="[^"]*"/g, '')
  return row + `<g aria-hidden="true" transform="translate(0 ${dy})">${copy}</g>`
}

function message(view: Diagram, edge: Edge, { points }: Route, p: Plates['ordinary']) {
  const color = deferred(view, edge) ? p.laterLine : p.stroke
  const { from, to } = endsOf(edge)
  const first = points[0]
  const last = points.at(-1)!
  const dash = edge.style === 'dotted' ? ' stroke-dasharray="4 5" stroke-linecap="round"' : ''
  const d = path(points, from === 'arrow' ? 7 : gap[from], to === 'arrow' ? 7 : gap[to], 6)
  const key = escape(edge.id)
  const dot = from === 'none' ? `<circle cx="${first.x}" cy="${first.y}" r="2.75" ${fill(color)}/>` : ''
  return (
    `<g data-route="${key}"><path d="${d}" fill="none" ${stroke(color)} stroke-width="1.5"${dash}/></g>` +
    `<g data-terminal="${key}" data-outcome="rest">` +
    dot +
    messageHead(from, first, points[1], color, p.paper) +
    messageHead(to, last, points.at(-2)!, color, p.paper) +
    '</g>'
  )
}

function labelText(edge: Edge, route: Route, number: string | undefined, p: Plates['ordinary'], halo: string) {
  const { label, points } = route
  const style = `text-anchor="middle" ${halo}`
  if (!label) {
    if (!number) return ''
    // A message without words has no label position. Put its number above its first segment.
    return text(number, (points[0].x + points[1].x) / 2, points[0].y - 10, p.muted, 400, 13, style)
  }
  const { x, y, lines = [edge.label] } = label
  return lines.map((line, i) => {
    const baseline = y + i * messageLine
    if (i || !number) return text(line, x, baseline, p.heading, 600, 13, style)
    return (
      `<text x="${x}" y="${baseline}" font-size="13" font-weight="600" ${fill(p.heading)} ${style}>` +
      `<tspan ${fill(p.muted)} font-weight="400">${escape(number)}  </tspan>${escape(line)}</text>`
    )
  }).join('')
}

function farEnd(view: Diagram, edge: Edge, { points }: Route, p: Plates['ordinary'], halo: string) {
  const from = view.nodes.findIndex((n) => n.id === edge.from)
  const to = view.nodes.findIndex((n) => n.id === edge.to)
  if (Math.abs(from - to) <= 1) return ''
  const other = (from < to ? 'to ' : 'from ') + oneLine(view.nodes[Math.max(from, to)].label)
  const left = Math.min(points[0].x, points.at(-1)!.x)
  return text(other, left + 10, points[0].y + 18, p.muted, 400, 13, halo)
}

/** Returns the marks between the ground and the legend, participants included. */
export function sequence(view: Diagram, geometry: Geometry, moment: Moment, plates: Plates): string {
  const { names, lines } = geometry.sequence!
  const p = plates.ordinary
  const lifelines = lines.map(({ x, top, bottom }) =>
    `<path d="M${x} ${top}V${bottom}" ${stroke(p.border)} stroke-width="1.25"/>`,
  ).join('')
  const edges = new Map(view.edges.map((edge) => [edge.id, edge]))
  const routes = new Map(geometry.routes.map((route) => [route.key, route]))
  const halo = `paint-order="stroke" ${stroke(p.paper)} stroke-width="5" stroke-linejoin="round"`
  let arrows = '',
    labels = ''
  for (const item of view.sequence!.items) {
    if (item.type !== 'message') continue
    const edge = edges.get(item.key)!
    const route = routes.get(item.key)!
    arrows += message(view, edge, route, p)
    labels += labelText(edge, route, item.number, p, halo)
    if (names === 'scroll') labels += farEnd(view, edge, route, p, halo)
  }
  return lifelines + arrows + labels + participants(view, geometry, moment, plates)
}
