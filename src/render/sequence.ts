/** Draws the participants and the messages between their lifelines in a sequence. */
import { insideText, type State } from '../contract.js'
import type { Box, Diagram, Edge, Geometry, LinkEnd, Moment, Part, Point, Route, SequenceItem } from '../contract.js'
import { messageLine, sheet } from '../outline.js'
import { momentOf } from '../story/moment.js'
import type { Draw } from './drawing.js'
import { gap, messageHead, plainEnds } from './ends.js'
import { glyphs, marks } from './glyphs.js'
import { escape, text } from './text.js'
import { boxEntries } from './legend.js'
import { job } from '../color/jobs.js'
import { hatching, plate, surfaceOf } from './parts.js'
import { fill, stroke, type Color, type Plates, type Surface } from './plates.js'
import { deferred, path } from './routes.js'
import { blocks, boxes, crosses, halo } from './sequence-blocks.js'
import { quietInks, stateLabels, type Quiet } from './sequence-states.js'

/** The circle where a message meets a line in the middle, Mermaid's `()`. */
const centralRadius = 4.5
/** Room for the cross where a line ends, so the mark of the message beside it can be seen. */
const crossRoom = 10
/** The dot where a message without a mark starts. */
const startRadius = 2.75
/** What each mark takes of its message, in pixels. */
const markLength: Record<LinkEnd, number> = {
  none: 0, arrow: 9, 'half-top': 9, 'half-bottom': 9, open: 9, circle: 10, cross: 15,
}
/** A message to its own sender leaves this much before its first turn. A mark that is longer already never grows. */
const mostMark = 12

function smallOutline(n: Part, { w, h }: Box, p: Surface, plates: Plates) {
  const { print, ground, corner, line } = plates.look
  const dash = n.outside ? '5 4' : undefined
  const outline = { color: n.outside ? p.muted : p.stroke, weight: n.inside ? line.opens : line.rest, dash }
  const face = n.outside ? p.outside : p.face
  const color = p === plates.waiting ? undefined : job(n)
  const drum = n.shape === 'cylinder'
  const back = n.shape === 'stacked' ? 2 * sheet : 0
  const shape = drum
    ? `d="M0 6C0 -2 ${w} -2 ${w} 6V${h - 6}c0 8 -${w} 8 -${w} 0Z"`
    : `width="${w - back}" height="${h - back}" rx="${corner.part}"`
  const front = print.draw({
    tag: drum ? 'path' : 'rect', geometry: shape, box: { x: 0, y: 0, w: w - back, h: h - back },
    size: 'small', by: 5, color: color && plates.ordinary[color], face, line: outline, edge: true,
    inner: drum ? { kind: 'lid', tag: 'path', geometry: `d="M0 6c0 8 ${w} 8 ${w} 0"`, dashed: true } : undefined,
  }, ground) + (n.kind === 'external' && !drum ? hatching(w - back, h - back, p.hatch) : '')
  if (!back) return front
  const look = `${fill(face)} ${stroke(outline.color)} stroke-width="${outline.weight}"` +
    (dash ? ` stroke-dasharray="${dash}"` : '')
  const behind = [back, sheet].map((x) => `<rect x="${x}" y="${back - x}" ${shape} ${look}/>`)
  return behind.join('') + `<g transform="translate(0 ${back})">${front}</g>`
}

/** A small name has no line for its state, so the state's mark sits on its lower edge. */
function badge(state: State, { w, h }: Box, p: Surface, weight: number) {
  const filled = state === 'waiting' || state === 'running'
  return (
    `<circle cx="${w - 13}" cy="${h}" r="8.5" ${fill(p.face)} ${stroke(p.stroke)} stroke-width="${weight}"/>` +
    `<path transform="translate(${w - 17.8} ${h - 4.8}) scale(.8)" d="${marks[state]}" ` +
    `${filled ? fill(p.ink) : `fill="none" ${stroke(p.ink)} stroke-width="1.8"`}/>`
  )
}

function small(n: Part, box: Box, state: State, plates: Plates) {
  const { x, y, lines, titleY, h } = box
  const p = plates[surfaceOf(n, state)]
  // Layout drops the first baseline to 36 px when the icon needs a row of its own.
  const beside = n.kind !== 'service' && titleY < 36
  let body = smallOutline(n, box, p, plates)
  if (n.kind !== 'service') {
    const top = beside && lines.length === 1 ? (n.inside ? titleY - 12 : h / 2 - 7) : 7
    body +=
      `<path transform="translate(8 ${top}) scale(.85)" d="${glyphs[n.kind]}" fill="none" ` +
      `${stroke(p.ink)} stroke-width="1.7" stroke-linejoin="round" stroke-linecap="round"/>`
  }
  for (const [i, line] of lines.entries())
    body += text(line, beside ? 27 : 9, titleY + i * messageLine, n.outside ? p.muted : p.ink, 650)
  if (n.inside) body += text(insideText(n.inside), 9, h - 10, p.action, 650)
  if (state !== 'idle') body += badge(state, box, p, plates.look.line.rest)
  return `<g data-node="${escape(n.id)}" data-state="${state}" transform="translate(${x} ${y})">${body}</g>`
}

function participants(view: Diagram, geometry: Geometry, moment: Moment, plates: Plates, created: Set<string>) {
  const { names, repeat, lines } = geometry.sequence!
  // The reason is on the line only, so the name says just the state.
  const facts = Object.fromEntries(view.nodes.map(({ id }) => [
    id, { state: moment?.facts[id].state ?? 'idle', detail: '', owner: null },
  ]))
  const boxes = new Map(geometry.boxes.map((b) => [b.id, b]))
  const draw = (n: Part) => {
    const box = boxes.get(n.id)!
    if (names) return small(n, box, facts[n.id].state, plates)
    return plate(moment ? n : { ...n, status: false }, box, facts, plates, false, false)
  }
  const row = view.nodes.map(draw).join('')
  if (repeat === undefined) return row
  // The bottom repeats the first row. A line that has ended doesn't reach it.
  const ended = new Set(lines.filter((line) => line.ended).map((line) => line.part))
  const first = view.nodes.filter((n) => !created.has(n.id))
  const dy = repeat - Math.min(...first.map((n) => boxes.get(n.id)!.y))
  const copy = first.filter((n) => !ended.has(n.id)).map(draw).join('').replace(/ data-node="[^"]*"/g, '')
  return row + (copy && `<g aria-hidden="true" transform="translate(0 ${dy})">${copy}</g>`)
}

type Central = Extract<SequenceItem, { type: 'message' }>['central']

/** How much a mark grows with the lines of the theme. */
const markScale = (end: LinkEnd, head: number) => Math.min(head, Math.max(1, mostMark / markLength[end]))

/** Draws something larger or smaller around a point that keeps its place. */
function sized(scale: number, { x, y }: Point, markup: string) {
  if (scale === 1 || !markup) return markup
  return `<g transform="translate(${x} ${y}) scale(${scale}) translate(${-x} ${-y})">${markup}</g>`
}

/** Moves a mark back along its message, which leaves a participant sideways. */
function back(at: Point, before: Point, distance: number): Point {
  return { x: at.x + Math.sign(before.x - at.x) * distance, y: at.y }
}

function messageInk(view: Diagram, edge: Edge, moment: Moment, { ordinary: p, look }: Plates, quiet?: Quiet) {
  const { rest, active } = look.link
  // What didn't play is a little finer than what did.
  if (quiet) return { ...quiet, width: rest - 0.25, weight: 600, number: quiet.words, skipped: true }
  if (moment?.current.includes(edge.id))
    return { line: p.action, width: active, words: p.action, weight: 700, number: p.action, skipped: false }
  if (moment && !moment.past.includes(edge.id))
    return { line: p.line, width: rest, words: p.muted, weight: 600, number: p.muted, skipped: false }
  const line = deferred(view, edge) ? p.laterLine : p.stroke
  return { line, width: rest, words: p.heading, weight: 600, number: p.muted, skipped: false }
}

function message(
  { line: color, width, skipped }: ReturnType<typeof messageInk>,
  edge: Edge,
  { points }: Route,
  { ordinary: p, look: { link } }: Plates,
  central: Central,
  crossed: (part: string, at: Point) => boolean,
) {
  const { from, to } = plainEnds(edge)
  const first = points[0]
  const last = points.at(-1)!
  const circled = { from: central === 'from' || central === 'both', to: central === 'to' || central === 'both' }
  const radius = centralRadius * link.head
  const room = (end: 'from' | 'to', at: Point) =>
    crossed(edge[end], at) ? crossRoom : circled[end] ? radius : 0
  const [before, after] = [room('from', first), room('to', last)]
  // The round caps reach into the gaps, so a heavy line needs wider ones to stay dotted.
  const dash = edge.style === 'dotted'
    ? ` stroke-dasharray="4 ${Math.max(5, width + 2.5)}" stroke-linecap="round"` : ''
  const reach = (end: LinkEnd) => (end === 'arrow' ? 7 : gap[end]) * markScale(end, link.head)
  const head = (end: LinkEnd, at: Point, next: Point) =>
    sized(markScale(end, link.head), at, messageHead(end, at, next, color, p.paper))
  // The loop of a message to its own sender is 22 px high, so it turns tighter than other links.
  const d = path(points, before + reach(from), after + reach(to), (link.turn * 3) / 5)
  const key = escape(edge.id)
  const circle = ({ x, y }: Point, r: number, look: string) => `<circle cx="${x}" cy="${y}" r="${r}" ${look}/>`
  const ring = `${fill(p.face)} ${stroke(color)} stroke-width="${link.rest}"`
  return (
    `<g data-route="${key}"><path d="${d}" fill="none" ${stroke(color)} stroke-width="${width}"${dash}/></g>` +
    `<g data-terminal="${key}" data-outcome="rest">` +
    (from === 'none' && !before && !skipped ? sized(link.head, first, circle(first, startRadius, fill(color))) : '') +
    head(from, back(first, points[1], before), points[1]) +
    head(to, back(last, points.at(-2)!, after), points.at(-2)!) +
    (circled.from ? circle(first, radius, ring) : '') +
    (circled.to ? circle(last, radius, ring) : '') +
    '</g>'
  )
}

function labelText(
  edge: Edge, route: Route, number: string | undefined, ink: ReturnType<typeof messageInk>, on: Color,
) {
  const { label, points } = route
  const style = `text-anchor="middle" ${halo(on)}`
  if (!label) {
    if (!number) return ''
    // A message without words has no label position. Put its number above its first segment.
    return text(number, (points[0].x + points[1].x) / 2, points[0].y - 10, ink.number, 400, 13, style)
  }
  const { x, y, lines = [edge.label] } = label
  return lines.map((line, i) => {
    const baseline = y + i * messageLine
    if (i || !number) return text(line, x, baseline, ink.words, ink.weight, 13, style)
    return (
      `<text x="${x}" y="${baseline}" font-size="13" font-weight="${ink.weight}" ${fill(ink.words)} ${style}>` +
      `<tspan ${fill(ink.number)} font-weight="400">${escape(number)}  </tspan>${escape(line)}</text>`
    )
  }).join('')
}

/** Finds what lies behind the last message of a participant, where the words of its cross go. */
function beneathLast(view: Diagram, beneath: Map<string, Color>, usual: Color) {
  return (part: string) => {
    const last = view.edges.findLast((edge) => edge.from === part || edge.to === part)
    return (last && beneath.get(last.id)) ?? usual
  }
}

function messagesIn(items: SequenceItem[]): Extract<SequenceItem, { type: 'message' }>[] {
  return items.flatMap((item) => {
    if (item.type === 'message') return [item]
    if (item.type === 'ground') return messagesIn(item.items)
    return item.type === 'block' ? item.branches.flatMap((branch) => messagesIn(branch.items)) : []
  })
}

/** Returns the marks between the ground and the legend, participants included. */
export function sequence(view: Diagram, geometry: Geometry, moment: Moment, plates: Plates): string {
  const { lines, far = [] } = geometry.sequence!
  const p = plates.ordinary
  const quiet = quietInks(view, p)
  const { areas, bars, headings, notes, beneath, created, skipped, skippedEnds, states } =
    blocks(view, geometry, plates, moment, quiet)
  const lifelines = lines.map(({ x, top, bottom }) =>
    `<path d="M${x} ${top}V${bottom}" ${stroke(p.border)} stroke-width="${plates.look.line.rest}"/>`,
  ).join('')
  const ends = new Map(lines.filter((line) => line.ended).map((line) => [line.part, line.bottom]))
  const crossed = (part: string, at: Point) => ends.get(part) === at.y
  const edges = new Map(view.edges.map((edge) => [edge.id, edge]))
  const routes = new Map(geometry.routes.map((route) => [route.key, route]))
  let arrows = '',
    labels = ''
  for (const { key, number, central } of messagesIn(view.sequence!.items)) {
    const edge = edges.get(key)!
    const route = routes.get(key)!
    const ink = messageInk(view, edge, moment, plates, skipped.has(key) ? quiet : undefined)
    arrows += message(ink, edge, route, plates, central, crossed)
    labels += labelText(edge, route, number, ink, beneath.get(key)!)
  }
  for (const { key, x, y, lines } of far) {
    const style = halo(beneath.get(key)!)
    const ink = skipped.has(key) ? quiet.words : p.muted
    labels += lines.map((line, i) => text(line, x, y + i * messageLine, ink, 400, 13, style)).join('')
  }
  return (
    areas +
    boxes(view, geometry, plates) +
    lifelines +
    bars +
    arrows +
    headings +
    labels +
    notes +
    crosses(geometry.sequence!, beneathLast(view, beneath, p.paper), plates, skippedEnds, quiet) +
    stateLabels(states, geometry.sequence!.states, moment, plates, quiet) +
    participants(view, geometry, moment, plates, created)
  )
}

/** Draws a sequence at one moment of its story, or the whole of it. */
export const conversation: Draw = (view, frame, layout, plates) => {
  const geometry = view.layouts[layout]
  return {
    markup: sequence(view, geometry, momentOf(view, frame), plates),
    height: geometry.height,
    boxes: (position) => boxEntries(view, geometry, plates, position),
  }
}
