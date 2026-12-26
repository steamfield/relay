/**
 * Stacks the parts of groups in groups in one column, for a phone and for graphs too crowded for anything else.
 * Links between neighbors run straight down. The others run in lanes on both sides of the column.
 */
import type { Box, Geometry, Group, Part, Point } from '../contract.js'
import { groupsAround } from '../groups.js'
import { circular } from '../outline.js'
import { piecesOf } from './areas.js'
import {
  allocate,
  distribute,
  inOrder,
  placesOf,
  spanOf,
  type Item,
  type Packing,
  type Span,
} from './column-lanes.js'
import {
  columnsFor,
  cornerRoom,
  narrowestArticle,
  outlineRoom,
  outlinesOf,
  ownRoom,
  reachToOutlines,
  type Columns,
} from './column-outlines.js'
import { LayoutError } from './error.js'
import { headingArea, placeHeading } from './headings.js'
import { measure, naturalWidth } from './measure.mjs'
import type { Area, MeasuredEdge, MeasuredView } from './measured.js'
import { groupStyle, headingWidth, ownGroup, type GroupStyle } from './nesting.js'
import { spreadLinks, straightOut } from './own-group.js'
import { morePlaces, trace } from './routes.js'
import { endpoint, grow, leastPitch, portsAt } from './stack.mjs'
import { tallest, trim } from './trim.mjs'

/** Between two links that run down from one part to the next. */
const directPitch = 24

/** Measures a part in the column, as tall as the links at its sides need. */
function sized(node: Part, nodes: Map<string, Part>, w: number, sides: Span[][], place: number, own: number): Box {
  const round = circular(node.shape)
  const box = measure(node, nodes, round ? Math.min(w, naturalWidth(node, nodes)) : w)
  const needed = sides.map((side) => {
    const ports = portsAt(side, place)
    if (!own) return 24 + leastPitch(ports) * (ports.length - 1)
    // The other links keep to the middle, and a link to the part's own group goes above or below them.
    return 24 + Math.max(18, leastPitch(ports)) * Math.max(0, ports.length - 1) + 24 * Math.ceil(own / 2)
  })
  const extra = Math.max(0, Math.max(...needed) - box.h)
  if (round) grow(box, extra, w)
  else if (!node.status && !node.subtitle && !node.inside && !node.rows.length && !node.owners.length)
    box.titleY += extra / 2
  box.h += extra
  return box
}

/** Places everything from the top down: parts, and where each group starts and ends. */
function rowsFor(
  view: MeasuredView,
  items: Item[],
  { direct, sides }: { direct: Span[]; sides: Span[][] },
  own: MeasuredEdge[],
  columns: Columns,
  style: GroupStyle,
  apart: number,
) {
  const nodes = new Map(view.nodes.map((node) => [node.id, node]))
  const tall = tallest(view.edges)
  const boxes: Box[] = []
  const at: number[] = []
  let y = 12 + tall
  /** Room under what a group holds, for a link from there to the group's own outline. */
  function bottomRoom(group: Group) {
    const inward = own.filter((edge) => ownGroup(view.groups, edge) === group.id)
    return Math.max(style.side, ...inward.map(({ text }) => (text ? 44 + text.rise : 24)))
  }
  function gapAfter(place: number) {
    const below = direct.filter(({ start, end }) => start <= place && place < end)
    const rises = below.flatMap(({ edge }) => (edge.text ? edge.text.rise : []))
    if (rises.length) return 52 + Math.max(...rises)
    // A message needs 42 px of a link to sit beside it.
    return below.length ? (view.story ? 44 : 40) : 18
  }
  for (const [i, item] of items.entries()) {
    if (item.type === 'part') {
      const ownLinks = own.filter(({ from, to }) => [from, to].includes(item.node.id)).length
      const box = sized(item.node, nodes, columns.w, sides, i, ownLinks)
      at[i] = y
      boxes[i] = { ...box, x: columns.x + (columns.w - box.w) / 2, y }
      y += box.h
    } else if (item.type === 'open') {
      at[i] = y
      y += style.top
    } else {
      y += bottomRoom(item.group)
      at[i] = y
    }
    if (item.type !== 'open' && items[i + 1]?.type !== 'close') y += gapAfter(i) + apart
  }
  return { boxes, at, height: y - apart - 6 + tall }
}

/** Where a link can run straight down without touching a heading on its way or a link beside it. */
function directX(
  { edge, start, end }: Span,
  siblings: Span[],
  used: number[],
  items: Item[],
  ends: Area[],
  outlines: Map<string, Area>,
  style: GroupStyle,
) {
  const left = Math.max(...ends.map(({ x }) => x)) + cornerRoom
  const right = Math.min(...ends.map(({ x, w }) => x + w)) - cornerRoom
  const middle = Math.round((left + right) / 2)
  // The outline that a link ends on is above its heading.
  const entered = items.slice(start + 1, end).flatMap((item) => (item.type === 'open' ? [item.group] : []))
  const headings = entered.map((group) => {
    const x = outlines.get(group.id)!.x + style.headingX
    return { from: x - 10, to: x + headingWidth(group, style) + 10 }
  })
  const free = (x: number) =>
    x >= left && x <= right && headings.every(({ from, to }) => x < from || x > to) &&
    used.every((other) => Math.abs(other - x) >= 12)
  const index = siblings.findIndex((span) => span.edge === edge)
  const wanted = middle + Math.round(directPitch * (index - (siblings.length - 1) / 2))
  for (let away = 0; away <= right - left; away += 4)
    for (const x of [wanted + away, wanted - away]) if (free(x)) return x
  throw new LayoutError(
    `The link ${edge.id} has no clear way down.`,
    'Shorten the group name or widen the diagram.',
    { link: edge.id },
  )
}

/** Routes every link that has a lane or runs straight down, by its ID. */
function routesOf(
  { direct, sides }: { direct: Span[]; sides: [Span[], Span[]] },
  items: Item[],
  boxes: Box[],
  at: number[],
  columns: Columns,
  outlines: Map<string, Area>,
  style: GroupStyle,
) {
  const routes = new Map<string, Point[]>()
  const areaAt = (place: number): Area => {
    const item = items[place]
    return item.type === 'part' ? boxes[place] : outlines.get(item.group.id)!
  }
  const bottomOf = (place: number) => at[place] + (items[place].type === 'part' ? boxes[place].h : 0)
  const placed: { start: number; end: number; x: number }[] = []
  for (const span of direct) {
    const { start, end, edge, forward } = span
    const beside = placed.filter((other) => other.start < end && start < other.end).map(({ x }) => x)
    const siblings = direct.filter((other) => other.start === start && other.end === end)
    const x = directX(span, siblings, beside, items, [areaAt(start), areaAt(end)], outlines, style)
    placed.push({ start, end, x })
    const points = [{ x, y: bottomOf(start) }, { x, y: at[end] }]
    routes.set(edge.id, forward ? points : points.reverse())
  }
  for (const [i, side] of sides.entries()) {
    for (const span of side) {
      const { edge, forward, offset } = span
      const x = i ? columns.x + columns.w + offset : columns.x - offset
      function endAt(start: boolean): Point[] {
        const place = start ? span.start : span.end
        if (items[place].type === 'part') {
          const end = endpoint(side, boxes, span, !i, start)
          return [end, { x, y: end.y }]
        }
        const { x: left, w } = areaAt(place)
        if (x < left + outlineRoom || x > left + w - outlineRoom)
          throw new LayoutError(
            `The link ${edge.id} doesn't reach its group.`,
            'Widen the diagram or reduce the number of links.',
            { link: edge.id },
          )
        return [{ x, y: at[place] }]
      }
      routes.set(edge.id, [...endAt(forward), ...endAt(!forward).reverse()])
    }
  }
  return routes
}

function arrange(
  view: MeasuredView,
  ranked: Part[],
  width: number,
  packing: Packing,
  own: MeasuredEdge[],
  spread: Set<MeasuredEdge>,
  rooms: number[],
) {
  const { groups, edges } = view
  const style = groupStyle(view, width < narrowestArticle)
  const items = inOrder(view, ranked)
  const places = placesOf(items)
  const spans = edges.filter((edge) => !own.includes(edge)).map((edge) => spanOf(edge, places))
  const plan = distribute(spans, items, packing.onRight)
  const reaches = plan.sides.map((side) => allocate(side, (place) => items[place].type !== 'part', packing))
  const depths = groups.map(({ id }) => groupsAround(groups, id).length)
  const outlined = plan.sides.map((side) => reachToOutlines(side, items, groups, style, packing.loose))
  const columns = columnsFor(view, width, style, depths, reaches, outlined, rooms, !!packing.split)
  const { boxes, at, height } = rowsFor(view, items, plan, own, columns, style, packing.apart ?? 0)
  const outlines = outlinesOf(view, places, plan.sides, at, columns, depths, style)
  const routes = routesOf(plan, items, boxes, at, columns, outlines, style)
  const titled = groups.map((group) => placeHeading(group, outlines.get(group.id)!, [...routes.values()], style))
  const headings = titled.map(headingArea)
  const areas = new Map<string, Area>([...outlines, ...boxes.filter(Boolean).map((box) => [box.id, box] as const)])
  const pieces = [...routes.values()].flatMap(piecesOf)
  for (const edge of own) {
    const group = ownGroup(groups, edge)!
    const inner = areas.get(edge.from === group ? edge.to : edge.from)!
    const others = [...boxes.filter((box) => box && box !== inner), ...headings]
    const points = straightOut(edge, inner, { ...outlines.get(group)!, id: group }, others, pieces, spread.has(edge))
    routes.set(edge.id, points)
    pieces.push(...piecesOf(points))
  }
  const outside = new Map(plan.sides.flatMap((side, i) =>
    side.map((span) => [span.edge.id, i === 1 && (packing.spread || span.outsideLabel)] as const)))
  const paths = edges.map(({ id }) => {
    const points = routes.get(id)!
    const [startPoint, bendPoints, endPoint] = [points[0], points.slice(1, -1), points.at(-1)!]
    return { sections: [{ startPoint, bendPoints, endPoint, labelRight: outside.get(id) }] }
  })
  const parts = view.nodes.map(({ id }) => areas.get(id) as Box)
  const links = trace(edges, paths, 0, [...parts, ...headings], width, height, morePlaces, titled)
  return trim({ width, height, boxes: parts, groups: titled, routes: links }, edges)
}

/**
 * From the most readable to the closest that links can still be told apart. All but the closest put their lanes
 * halfway between the outlines of a phone, which are 8 px apart.
 */
const packings: Packing[] = [
  { pitch: 16, first: 20 },
  { pitch: 16, first: 20, spread: true },
  { pitch: 16, first: 20, onRight: 'text' },
  { pitch: 8, first: 12 },
  { pitch: 8, first: 12, onRight: 'text' },
  { pitch: 8, first: 12, spread: true },
  { pitch: 8, first: 12, split: true },
  { pitch: 8, first: 12, onRight: 'all', split: true },
  { pitch: 5, first: 14, split: true, loose: true },
  { pitch: 5, first: 14, onRight: 'text', split: true, loose: true },
  { pitch: 5, first: 14, onRight: 'all', split: true, loose: true },
  { pitch: 5, first: 14, spread: true, split: true, loose: true },
]

/**
 * Places groups in groups in one column that always keeps to the width.
 *
 * @param ranked - The parts from the first to the last.
 * @throws {LayoutError} When not even the closest packing has room, or a heading is wider than its group.
 */
export function column(
  view: MeasuredView,
  ranked: Part[],
  width: number,
): Omit<Geometry, 'solves'> {
  const labeled = view.edges.some(({ text }) => text)
  const tall = tallest(view.edges)
  const usual = packings.filter(({ spread, onRight }) => labeled || !(spread || onRight === 'text'))
  // Parts further from each other leave room for text of several lines to go one above the other.
  const ways = tall ? [...usual, ...usual.map((packing) => ({ ...packing, apart: tall + 5 }))] : usual
  const own = view.edges.filter((edge) => ownGroup(view.groups, edge) !== undefined)
  const spread = spreadLinks(view.groups, own)
  const rooms = ownRoom(own, spread.size > 0)
  // For a pair the bottom and the right suffice, without taking more room from the parts on a phone.
  const pairs = spreadLinks(view.groups, own, 2)
  let failure
  for (const sides of pairs.size > spread.size ? [spread, pairs] : [spread]) {
    for (const way of ways) {
      try {
        return arrange(view, ranked, width, way, own, sides, rooms)
      } catch (error) {
        if (!(error instanceof LayoutError)) throw error
        failure ??= error
      }
    }
  }
  throw failure
}
