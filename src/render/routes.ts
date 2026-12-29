/** Draws the links, their messages and the current direction of each delivery. */
import { linkBetween } from '../links.js'
import { direction, type Diagram, type Edge, type Point, type Route, type Transfer } from '../contract.js'
import { labelLine } from '../outline.js'
import type { Frame } from '../story/sample.js'
import { gap, mark, marksFor, scaleOf } from './ends.js'
import { escape, text } from './text.js'
import { job } from '../color/jobs.js'
import { fill, own, stroke, type Color, type Plates } from './plates.js'

function inset(a: Point, b: Point, distance: number) {
  const x = b.x - a.x,
    y = b.y - a.y,
    k = Math.min(0.5, distance / Math.hypot(x, y))
  return a.x + x * k + ' ' + (a.y + y * k)
}

/** The dashes of a dotted link. The round caps reach into the gaps, so a heavy line needs wider ones to stay dotted. */
export const dotted = (weight: number) =>
  `stroke-dasharray="4 ${Math.max(5, weight + 2)}" stroke-linecap="round"`

/** Round each turn and leave room at both ends for the written marks. */
export function path(points: Point[], from: number, to: number, radius: number) {
  let d = 'M' + inset(points[0], points[1], from)
  for (let i = 1; i < points.length - 1; i++) {
    const point = points[i]
    d += 'L' + inset(point, points[i - 1], radius)
    d += 'Q' + point.x + ' ' + point.y + ' ' + inset(point, points[i + 1], radius)
  }
  return d + 'L' + inset(points.at(-1)!, points.at(-2)!, to)
}

/** Only a one-way open message or a dotted flowchart link to background work means nobody waits. */
export function deferred(view: Diagram, edge: Edge) {
  if (view.type === 'sequence') return edge.ends?.from === 'none' && edge.ends.to === 'open'
  const ends = view.nodes.filter((n) => n.id === edge.from || n.id === edge.to)
  return edge.style === 'dotted' && ends.some((n) => job(n) === 'later') && ends.every((n) => n.shape !== 'note')
}

function linkText(edge: Edge, label: NonNullable<Route['label']>, p: Plates['ordinary'], taken?: Color) {
  const { x, y, lines = [edge.label] } = label
  const outline =
    `text-anchor="middle" paint-order="stroke" ${stroke(p.paper)} stroke-width="4" stroke-linejoin="round"`
  const ink = taken ?? own(edge.paint?.text, p.muted)
  return lines.map((line, i) => text(line, x, y + i * labelLine, ink, 600, 12, outline)).join('')
}

/** Where the mark at one end of a link goes. Null leaves out the dot where it starts. */
type Seat = (part: string, at: Point, starts: boolean) => Point | null

// A wrapped name cannot be recovered from its lines, and a part can have other words under it.
function names(view: Diagram) {
  const part = (id: string, label: string, parent?: string | null) =>
    `<metadata data-part="${escape(id)}" data-name="${escape(label)}"` +
    (parent ? ` data-in="${escape(parent)}"` : '') + '/>'
  return view.nodes.map((n) => part(n.id, n.label, n.group)).join('') +
    view.groups.map((g) => part(g.id, g.label, g.parent)).join('')
}

function connection(edge: Edge) {
  const { from, to } = direction(edge)
  return ` data-from="${escape(from)}" data-to="${escape(to)}"` +
    (edge.label ? ` data-label="${escape(edge.label)}"` : '') +
    (edge.ends?.from === 'arrow' && edge.ends.to === 'arrow' ? ' data-both=""' : '')
}

function wire(
  view: Diagram,
  edge: Edge,
  points: Point[],
  t: Transfer | undefined,
  held: boolean,
  flying: boolean,
  p: Plates['ordinary'],
  link: Plates['look']['link'],
  seat: Seat,
  traceable: boolean,
) {
  const resting = deferred(view, edge) ? p.laterLine : view.story ? p.line : p.stroke
  const color = t ? (t.tone ? p.attention : p.action)
    : held ? p.ink : own(edge.paint?.line, edge.heavy ? p.ink : resting)
  const weight = held ? link.held : edge.heavy ? link.main : t ? link.active : link.rest
  const dash = edge.style === 'dotted' ? dotted(weight) : ''
  const { from, to } = marksFor(edge, t)
  const startScale = scaleOf(from, link.head), endScale = scaleOf(to, link.head)
  const d = path(points, gap[from] * startScale, gap[to] * endScale, link.turn)
  const key = escape(edge.id)
  const line =
    `<g data-route="${key}"${traceable ? connection(edge) : ''} fill="none">` +
    `<path d="${d}" ${stroke(color)} stroke-width="${weight}" ${dash}/></g>`
  const first = points[0]
  const last = points.at(-1)!
  const start = t?.reverse ? last : seat(edge.from, first, true)
  const dot =
    view.story && start && (t?.reverse ? to : from) === 'none'
      ? `<circle cx="${start.x}" cy="${start.y}" r="${2.75 * link.head}"/>`
      : ''
  const outcome = flying ? 'in-transit' : t ? t.tone || 'delivered' : held ? 'held' : 'rest'
  const ends =
    `<g ${fill(color)} data-terminal="${key}" data-outcome="${outcome}">` +
    dot +
    mark(from, first, points[1], color, p.paper, startScale) +
    mark(to, seat(edge.to, last, false)!, points.at(-2)!, color, p.paper, endScale) +
    '</g>'
  return { color, line, ends }
}

/** Keep ownership on its physical edge, even when a separate reply link exists. */
export function routes(
  view: Diagram, geometry: Route[], frame: Frame, p: Plates['ordinary'], look: Plates['look'],
  seat: Seat = (_, at) => at,
  inline?: 'wide' | 'compact',
) {
  const traceable = !!inline && !view.type && !view.story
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
  const footnotes: { lines: string[]; color: Color }[] = []
  let wires = traceable && inline === 'wide' && geometry.length ? names(view) : '',
    labels = '',
    marks = ''
  for (const { key, points, label, messages } of geometry) {
    const edge = edges.get(key)!
    const t = latest.get(key)
    const { line, ends, color } = wire(
      view, edge, points, t, holds.has(key), flying.has(key), p, look.link, seat, traceable,
    )
    wires += line
    marks += ends
    const final = last.get(key)
    const note =
      t && final?.label === t.label && final.reverse === t.reverse
        ? messages?.find((m) => m.step === frame.step)
        : undefined
    if (note?.y) labels += text(note.lines[0], note.x, note.y, color, 600, 12, 'text-anchor="middle"')
    else if (note) footnotes.push({ lines: note.lines, color })
    if (label) {
      const words = linkText(edge, label, p, view.type && t && color)
      labels += traceable ? `<g data-route-label="${escape(key)}">${words}</g>` : words
    }
  }
  return { wires, labels, marks, footnotes }
}
