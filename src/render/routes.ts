/** Draws the links, their messages and the current direction of each delivery. */
import { linkBetween } from '../links.js'
import type { Diagram, Edge, Point, Route } from '../contract.js'
import type { Frame } from '../story/sample.js'
import { escape, text } from './ink.js'
import { job } from './parts.js'
import { fill, stroke, type Color, type Plates } from './plates.js'

function inset(a: Point, b: Point) {
  const x = b.x - a.x,
    y = b.y - a.y,
    k = Math.min(0.5, 10 / Math.hypot(x, y))
  return a.x + x * k + ' ' + (a.y + y * k)
}

function path(points: Point[]) {
  let d = 'M' + points[0].x + ' ' + points[0].y
  for (let i = 1; i < points.length - 1; i++) {
    const point = points[i]
    d += 'L' + inset(point, points[i - 1]) + 'Q' + point.x + ' ' + point.y + ' ' + inset(point, points[i + 1])
  }
  return d + 'L' + points.at(-1)!.x + ' ' + points.at(-1)!.y
}

/** Dotted links around a queue or worker carry work that nobody is waiting for. */
export function deferred(view: Diagram, edge: Edge) {
  return (
    edge.style === 'dotted' &&
    view.nodes.some((n) => (n.id === edge.from || n.id === edge.to) && job(n) === 'later')
  )
}

/** Keep ownership on its physical edge, even when a separate reply link exists. */
export function routes(view: Diagram, geometry: Route[], frame: Frame, p: Plates['ordinary']) {
  const edges = new Map(view.edges.map((e) => [e.id, e]))
  const holds = new Set<string>()
  for (const [resource, { owner }] of Object.entries(frame.facts)) {
    if (owner) holds.add(linkBetween(view.edges, owner, resource)!.id)
  }
  const latest = new Map(frame.outcomes.map((t) => [t.key, t]))
  // Reverse the terminal at departure. Refusals and attention marks only appear on arrival.
  for (const flight of frame.flights) latest.set(flight.key, { ...flight, tone: '' })
  const flying = new Set(frame.flights.map((t) => t.key))
  // The reserved label slot describes the last use of a link in a step.
  // Earlier messages stay in the delivery list until that use actually starts.
  const last = new Map(
    view.story?.steps
      .find((step) => step.id === frame.step)
      ?.timed.flatMap((phase) => phase.transfers)
      .map((t) => [t.key, t]),
  )
  // Without packets to follow, the line and its arrowhead already show where a link starts and ends.
  const plain = !view.story
  const footnotes: { lines: string[]; color: Color }[] = []
  let wires = '',
    labels = '',
    marks = ''
  for (const route of geometry) {
    const { key, points, label } = route
    const edge = edges.get(key)!,
      t = latest.get(key)
    const held = holds.has(key)
    const resting = deferred(view, edge) ? p.laterLine : plain ? p.stroke : p.line
    const color = t ? (t.tone ? p.attention : p.action) : held || edge.heavy ? p.ink : resting
    const weight = held ? 3 : edge.heavy ? 2 : t ? 2.5 : 1.5
    const d = path(points)
    const dash = edge.style === 'dotted' ? 'stroke-dasharray="4 5" stroke-linecap="round"' : ''
    wires += `<g data-route="${escape(key)}" fill="none"><path d="${d}" ${stroke(color)} stroke-width="${weight}" ${dash}/></g>`
    const final = last.get(key)
    const note =
      t && final?.label === t.label && final.reverse === t.reverse
        ? route.messages?.find((m) => m.step === frame.step)
        : undefined
    if (note?.y) labels += text(note.lines[0], note.x, note.y, color, 600, 12, 'text-anchor="middle"')
    else if (note) footnotes.push({ lines: note.lines, color })
    if (label)
      labels += text(
        edge.label,
        label.x,
        label.y,
        p.muted,
        600,
        12,
        `text-anchor="middle" paint-order="stroke" ${stroke(p.paper)} stroke-width="4" stroke-linejoin="round"`,
      )
    const start = t?.reverse ? points.at(-1)! : points[0]
    const end = t?.reverse ? points[0] : points.at(-1)!
    const before = t?.reverse ? points[1] : points.at(-2)!
    const angle = (Math.atan2(end.y - before.y, end.x - before.x) * 180) / Math.PI
    let head = 'M0 0L-8 -4.5V4.5Z'
    if (t?.tone === 'blocked') head = 'M-2 -6H-4V6H-2Z M-5 0L-13 -4.5V4.5Z'
    if (t?.tone === 'attention') head += ' M-11 0V10H-16L-14 8L-16 6H-9.5V0Z'
    marks += `<g ${fill(color)} data-terminal="${escape(key)}" data-outcome="${flying.has(key) ? 'in-transit' : t ? t.tone || 'delivered' : held ? 'held' : 'rest'}">${plain ? '' : `<circle cx="${start.x}" cy="${start.y}" r="2.75"/>`}<path transform="translate(${end.x} ${end.y}) rotate(${angle})" d="${head}"/></g>`
  }
  return { wires, labels, marks, footnotes }
}
