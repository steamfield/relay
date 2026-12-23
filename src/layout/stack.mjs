import { heading } from '../contract.js'
/** Single-column fallback with explicit side lanes for bypasses and reverse paths. */
import { labelError, trace } from './routes.mjs'
import { measure, minimumWidth, naturalWidth, textWidth } from './measure.mjs'
import { circular } from '../outline.js'
import { LayoutError } from './error.js'
import { tallest, trim } from './trim.mjs'

/** Between a link and the text beside it. */
const textGap = 10
/** The space `verify` wants around the text of a link. */
const textMargin = 5
/** The height of one line beside a loop, with the space around it. */
const loopText = 21
/** Keeps a link off the rounded corners of a part, and off the empty ones of a stack. */
const cornerRoom = 16

function conflict(a, b) {
  return (
    (a.start < b.start && b.start < a.end && a.end < b.end) ||
    (b.start < a.start && a.start < b.end && b.end < a.end)
  )
}

function interval(edge, ids) {
  const start = ids.indexOf(edge.from),
    end = ids.indexOf(edge.to)
  return { edge, start: Math.min(start, end), end: Math.max(start, end), forward: start < end }
}

/** How bad it is to put a link on a side: crossings count most, then how full the side is. */
export function channelCost(side, current) {
  const crossings = side.filter((link) => conflict(link, current)).length
  return 100 * crossings + side.length
}

function distribute(edges, ordered) {
  const ids = ordered.map((n) => n.id)
  const sides = [[], []]
  const direct = []
  const spans = edges.map((edge) => interval(edge, ids))
  for (const link of spans.toSorted((a, b) => b.end - b.start - (a.end - a.start))) {
    const target = ordered[link.end]
    const entersGroup = target.group && target.group !== ordered[link.start].group
    const adjacent = link.forward && link.end === link.start + 1 && !entersGroup
    if (adjacent && !direct.some((s) => s.start === link.start)) {
      direct.push(link)
      continue
    }
    link.outsideLabel = adjacent || link.start === link.end
    const side = channelCost(sides[0], link) <= channelCost(sides[1], link) ? 0 : 1
    sides[side].push(link)
  }
  return { sides, direct }
}

/** Lanes sit 12 px apart with their labels outside the last one, unless each label gets a column of its own. */
function allocate(side, inset, spread) {
  const lanes = []
  for (const span of side.toReversed()) {
    const available = lanes.findIndex((lines) => lines.every((l) => l.end < span.start || span.end < l.start))
    span.lane = available < 0 ? lanes.length : available
    lanes[span.lane] ??= []
    lanes[span.lane].push(span)
  }
  const room = (spans) => Math.max(0, ...spans.map(({ edge }) => (edge.text ? edge.text.w + 14 : 0)))
  let offset = 0
  for (const [i, spans] of lanes.entries()) {
    if (i) offset += 12 + (spread ? room(lanes[i - 1]) : 0)
    for (const span of spans) span.offset = offset
  }
  return lanes.length ? inset + 20 + offset + room(spread ? lanes.at(-1) : side) : inset
}

function columnWidth(room, sides) {
  if (room < minimumWidth) {
    const labels = sides.flat().filter((s) => s.edge.label && s.outsideLabel)
    const [widest] = labels.sort((a, b) => b.edge.text.w - a.edge.text.w)
    if (widest) throw labelError(widest.edge.id)
  }
  return Math.min(312, room)
}

/** The links that meet one side of the part at `index`, from the top down. */
export function portsAt(side, index) {
  const incident = side.flatMap((s) => [
    ...(s.start === index ? [s] : []),
    ...(s.end === index ? [s] : []),
  ])
  // A loop between arrivals and departures leaves its label clear of both sets of lanes.
  const loop = (s) => Number(s.start === s.end)
  // Links between the same two parts arrive in the opposite order, so they run beside each other and never cross.
  const beside = (a, b) =>
    a.start < index && b.end === index && a.end === index ? side.indexOf(b) - side.indexOf(a) : 0
  incident.sort((a, b) => a.start - b.start || loop(b) - loop(a) || b.end - a.end || beside(a, b))
  return incident
}

/** The least space between the ports on one side of a part. Text of several lines beside a loop needs more. */
export function leastPitch(incident) {
  const rise = tallest(incident.filter((s) => s.start === s.end).map((s) => s.edge))
  return rise ? Math.ceil((loopText + rise) / 2) : 12
}

/** Where a link in a side lane meets its part. */
export function endpoint(side, boxes, link, left, start) {
  const index = start ? link.start : link.end
  const box = boxes[index]
  const incident = portsAt(side, index)
  const port = start ? incident.indexOf(link) : incident.lastIndexOf(link)
  const offset = port - (incident.length - 1) / 2
  const least = leastPitch(incident)
  const pitch = Math.min(Math.max(18, least), (box.h - 24) / Math.max(1, incident.length - 1))
  if (incident.length > 1 && pitch < least) throw new LayoutError('Connections crowd ' + box.id + '.', 'Reduce the number of branches.')
  return { x: left ? box.x : box.x + box.w, y: box.y + box.h / 2 + pitch * offset }
}

/** A link runs down the middle, or further left when its text needs more than half the column. */
function directX({ text }, width) {
  if (!text?.rise || text.w + textGap <= width / 2) return width / 2
  return Math.max(cornerRoom, Math.floor((width - text.w - textGap) / 2))
}

function paths({ sides, direct }, boxes, inset, spread, column) {
  const sections = new Map()
  for (const { start, end, edge } of direct) {
    const a = boxes[start],
      b = boxes[end]
    const middle = column.x + column.w / 2
    // Text of several lines pushes its link left, but never past the end of a part that is narrower than the column.
    const x = Math.min(middle, Math.max(column.x + directX(edge, column.w), a.x + cornerRoom, b.x + cornerRoom))
    sections.set(edge, { labelRight: x < middle, startPoint: { x, y: a.y + a.h }, endPoint: { x, y: b.y } })
  }
  for (const [index, side] of sides.entries()) {
    for (const link of side) {
      const { forward, edge, offset } = link
      const a = endpoint(side, boxes, link, !index, forward)
      const b = endpoint(side, boxes, link, !index, !forward)
      const x = index ? column.x + column.w + 20 + inset + offset : column.x - 20 - inset - offset
      sections.set(edge, {
        labelRight: index === 1 && (spread || link.outsideLabel),
        startPoint: a,
        endPoint: b,
        bendPoints: [
          { x, y: a.y },
          { x, y: b.y },
        ],
      })
    }
  }
  return sections
}

function groupOutline(group, boxes, column) {
  const children = boxes.filter((b) => group.nodes.includes(b.id))
  const first = children[0],
    last = children.at(-1)
  const y = first.y - 34
  if (
    textWidth(heading(group)) > column.w ||
    boxes.slice(boxes.indexOf(first), boxes.indexOf(last) + 1).length !== children.length
  )
    throw new LayoutError(
      'Cannot fit the group ' + group.label + '.',
      'Shorten its title or widen the diagram.',
    )
  return {
    id: group.id,
    x: column.x - 12,
    y,
    w: column.w + 24,
    h: last.y + last.h + 12 - y,
    headingX: column.x,
    headingY: y + 19,
    headingWidth: textWidth(heading(group)),
  }
}

/**
 * Stack an ordered set of parts without duplicating links or shrinking labels.
 * @throws {LayoutError} When terminals, text or outlines would collide.
 */
export function stack(view, ranked, width) {
  const tall = tallest(view.edges)
  const ways = [{ spread: false, apart: 0 }]
  // Several labels in one side lane need more width, which few drawings can spare on a phone.
  if (view.edges.some((edge) => edge.label)) ways.push({ spread: true, apart: 0 })
  // Parts further from each other leave room for text of several lines to go one above the other.
  const apart = tall && tall + textMargin
  if (tall) ways.push({ spread: false, apart }, { spread: true, apart })
  let failure
  for (const way of ways) {
    try {
      return arrange(view, ranked, width, way)
    } catch (error) {
      if (!(error instanceof LayoutError)) throw error
      failure ??= error
    }
  }
  throw failure
}

/** Widens a circle by what its links add to its height, and keeps its text in the middle. */
export function grow(box, extra, room) {
  if (box.w + extra > room)
    throw new LayoutError('Connections crowd ' + box.id + '.', 'Reduce the number of branches.')
  box.w += extra
  box.titleY += extra / 2
  box.detailY += extra / 2
  if (box.ownerLines) box.ownerY += extra / 2
}

function arrange(view, ranked, width, { spread, apart }) {
  // Keep a group contiguous even when an external peer belongs to an intermediate rank.
  const ordered = []
  const emitted = new Set()
  for (const node of ranked) {
    if (!node.group) ordered.push(node)
    else if (!emitted.has(node.group)) {
      ordered.push(...ranked.filter((n) => n.group === node.group))
      emitted.add(node.group)
    }
  }
  const nodes = new Map(ordered.map((n) => [n.id, n]))
  const plan = distribute(view.edges, ordered)
  const inset = view.groups.length ? 12 : 0
  const [left, right] = plan.sides.map((side) => allocate(side, inset, spread))
  const measureWidth = columnWidth(width - left - right - 16, plan.sides)
  const x = Math.floor((width - measureWidth + left - right) / 2)
  const tall = tallest(view.edges)
  let y = 12 + tall
  const boxes = ordered.map((node, i) => {
    const group = view.groups.find((g) => g.nodes.includes(node.id))
    const previous = ordered[i - 1]
    if (group && !group.nodes.includes(previous?.id)) y += 34
    const round = circular(node.shape)
    const box = measure(node, nodes, round ? Math.min(measureWidth, naturalWidth(node, nodes)) : measureWidth)
    const needed = plan.sides.map((side) => {
      const incident = portsAt(side, i)
      return 24 + leastPitch(incident) * (incident.length - 1)
    })
    const extra = Math.max(0, Math.max(...needed) - box.h)
    if (round) grow(box, extra, measureWidth)
    else if (!node.status && !node.subtitle && !node.inside && !node.rows.length && !node.owners.length)
      box.titleY += extra / 2
    box.h += extra
    const placed = { ...box, x: x + (measureWidth - box.w) / 2, y }
    const edge = plan.direct.find((s) => s.start === i)?.edge
    y += box.h + (edge?.label ? 52 + edge.text.rise : edge ? 40 : 18) + apart
    if (group && !group.nodes.includes(ordered[i + 1]?.id)) y += 12
    return placed
  })
  const height = y - 6 + tall
  const column = { x, w: measureWidth }
  const groups = view.groups.map((group) => groupOutline(group, boxes, column))
  const headings = groups.map((g) => ({ x: g.headingX, y: g.y, w: g.w - 24, h: 24 }))
  const sections = paths(plan, boxes, inset, spread, column)
  const links = view.edges.map((edge) => ({ sections: [sections.get(edge)] }))
  const routes = trace(view.edges, links, 0, [...boxes, ...headings], width, height)
  return trim({ width, height, boxes, groups, routes }, view.edges)
}
