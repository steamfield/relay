/**
 * Stacks a drawing in one column for a phone. A link to the next part runs down the middle. Every other one
 * leaves the right of its part, with its text there, and runs in a lane further right.
 */
import type { Box, Geometry, Group, Part, Point, View } from '../contract.js'
import { groupsAround } from '../groups.js'
import { inOrder, placesOf, spanOf, type Item, type Places } from './column-lanes.js'
import { LayoutError } from './error.js'
import { barPitch, barReach, markSize } from './marks.js'
import { measureState, stateWidth, wrapBeside } from './measure.mjs'
import { groupStyle, headingWidth, ownGroup, type GroupStyle } from './nesting.js'
import { piecesOf, type Area, type MeasuredEdge, type MeasuredView } from './own-group.js'
import { sizeOf, textArea } from './type.mjs'

/** How wide a line of text beside a part can be, from the most readable to the least. */
const textWidths = [96, 72]
const narrowestState = 124
const widestState = 150
/** The widest state that can stand beside a choice. */
const widestBeside = 128
/** From a part to the edge of the drawing or to the outline around it. */
const margin = 8
/** From the edge of the drawing to an outermost group. */
const groupMargin = 2
/** A heading a little lower than a flowchart's, clear of a link that ends on the outline above it. */
const headingRoom = { headingY: 21, top: 34 }
/** From a part to the text of a link that leaves it. */
const textGap = 10
/** Between two lanes, and from a lane to what it passes. */
const lanePitch = 8
/** Between two links at the side of a part, and the least length of a link's first and last stretch. */
const portPitch = 12
/** From a link up to the last baseline of its text, and from a line of text to a link above it. */
const [textLift, textClear] = [9, 5]
/** Keeps links off the rounded corners of a state. */
const corner = 14
/** Between two parts, by what links them. Text needs 15 more for each further line. */
/** From a part down to the text on the link to the next one, which leaves the same above it as below. */
const textDrop = 33
const gaps = { none: 24, mark: 27, plain: 42, text: 58 }

const isBar = ({ mark }: Part) => mark === 'fork' || mark === 'join'
const isDot = ({ mark }: Part) => mark === 'start' || mark === 'end'

type Text = { lines: string[]; w: number; rise: number }
const textOf = (edge: MeasuredEdge) => (edge.text || undefined) as Text | undefined

/** A link that doesn't run down the middle. */
interface Lane {
  edge: MeasuredEdge
  /** The upper and the lower place in the column. */
  start: number
  end: number
  forward: boolean
  /** The innermost group around both ends. */
  scope: string | undefined
  /** The group its other end is on, when it comes from inside that group. It goes straight there. */
  own?: string
  /** Where its text goes: beside one of its ends, or on the lane when both are too small for that. */
  textAt?: 'from' | 'to' | 'lane'
  x: number
}

/** One end of a lane, at the right of a part or a group. */
interface End {
  lane: Lane
  side: 'from' | 'to'
  /** Its lane goes up from here. */
  up: boolean
  text?: Text
  /** From the top of the part, once it's placed. */
  offset: number
  /** On a bar, how far right of the middle of the column the link meets it. */
  exit?: number
}

/** What stands in the column, with the ends of the lanes at its right. */
interface Row {
  item: Item
  ends: End[]
  box?: Box
  /** Room for text and links above and below the box itself. */
  above: number
  below: number
}

/** A state beside a choice, instead of in the column. */
interface Beside {
  choice: Part
  state: Part
  enters: MeasuredEdge
  leaves?: MeasuredEdge
}

/** Finds the states that can stand beside the choice that leads to them, because nothing else does. */
function statesBeside({ nodes, groups, edges }: MeasuredView): Beside[] {
  return nodes.flatMap((choice): Beside[] => {
    if (choice.mark !== 'choice') return []
    const out = edges.filter(({ from }) => from === choice.id)
    if (out.length !== 2 || edges.filter(({ to }) => to === choice.id).length > 1) return []
    for (const enters of out.toReversed()) {
      const state = nodes.find(({ id, mark, group }) => id === enters.to && !mark && group === choice.group)
      if (!state || stateWidth(state, false) > widestBeside) continue
      const others = edges.filter((edge) => edge !== enters && [edge.from, edge.to].includes(state.id))
      const [leaves] = others
      if (others.length > 1 || (leaves && (leaves.from !== state.id || leaves.to === state.id || leaves.label))) continue
      if (leaves && ownGroup(groups, leaves) !== undefined) continue
      return [{ choice, state, enters, ...(leaves && { leaves }) }]
    }
    return []
  })
}

/** The links that run down the middle, by the number of parts above them, and the lanes of all the others. */
function distribute(view: MeasuredView, items: Item[], besides: Beside[]) {
  const places = placesOf(items)
  // What leaves a state beside a choice starts at the height of the choice.
  for (const { choice, state } of besides) places.set(state.id, places.get(choice.id)!)
  const isPart = ({ type }: Item) => type === 'part'
  const partsUntil = (place: number) => items.slice(0, place + 1).filter(isPart).length
  const besideLinks = new Set(besides.map(({ enters }) => enters))
  const isBeside = (id: string) => besides.some(({ state }) => state.id === id)
  const direct = new Map<number, MeasuredEdge>()
  const lanes: Lane[] = []
  for (const edge of view.edges) {
    if (besideLinks.has(edge)) continue
    const own = ownGroup(view.groups, edge)
    const { start, end, forward } = spanOf(edge, places)
    const between = items.slice(start + 1, end).some(isPart)
    const gap = partsUntil(start)
    if (forward && !own && !between && !direct.has(gap) && !isBeside(edge.from)) {
      direct.set(gap, edge)
      continue
    }
    const around = groupsAround(view.groups, edge.to)
    const scope = groupsAround(view.groups, edge.from).find((id) => around.includes(id))
    if (!own) {
      lanes.push({ edge, start, end, forward, scope, x: 0 })
      continue
    }
    const inner = places.get(own === edge.to ? edge.from : edge.to)!.top
    lanes.push({ edge, start: inner, end: inner, forward: true, scope, own, x: 0 })
  }
  return { places, direct, lanes, partsUntil }
}

/** Where the text of a lane goes. A dot is too small to have it beside it. */
function placeText(lane: Lane, items: Item[], places: Places) {
  if (!lane.edge.text) return
  const roomy = (id: string) => {
    const item = items[places.get(id)!.top]
    return item.type !== 'part' || !isDot(item.node)
  }
  lane.textAt = roomy(lane.edge.from) ? 'from' : roomy(lane.edge.to) ? 'to' : 'lane'
  if (lane.own) lane.textAt = lane.edge.to === lane.own ? 'from' : 'to'
}

/** The ends at one place from the top down, so that the lanes that leave there don't cross each other. */
function endsAt(place: number, lanes: Lane[], besides: Beside[]): End[] {
  const leaves = new Set(besides.map((beside) => beside.leaves))
  const end = (lane: Lane, side: 'from' | 'to', up: boolean): End =>
    ({ lane, side, up, offset: 0, ...(lane.textAt === side && { text: textOf(lane.edge) }) })
  const size = (lane: Lane) => lane.end - lane.start
  const inward = lanes.toSorted((a, b) => size(a) - size(b))
  const ups = inward.filter((lane) => lane.end === place && lane.start !== place)
    .map((lane) => end(lane, lane.forward ? 'to' : 'from', true))
  const downs = inward.filter((lane) => lane.start === place && lane.end !== place && !leaves.has(lane.edge))
    .map((lane) => end(lane, lane.forward ? 'from' : 'to', false))
  // What leaves a state beside a choice and goes up arrives like any other link.
  const here = inward.filter((lane) => lane.start === place && lane.end === place).flatMap((lane) =>
    lane.own ? [end(lane, lane.own === lane.edge.to ? 'from' : 'to', false)] : [end(lane, 'from', false), end(lane, 'to', true)])
  return [...ups.filter(({ lane, side }) => !(leaves.has(lane.edge) && side === 'from')), ...here, ...downs.toReversed()]
}

/** Spaces the ends out from the first one, with room for the text above each link. */
function stackEnds(ends: End[]) {
  let last = 0
  for (const [i, end] of ends.entries()) {
    if (i) last += end.text ? portPitch + textLift + textClear + end.text.rise : portPitch
    end.offset = last
  }
  const [first] = ends
  return { last, lead: first?.text ? portPitch + textLift + first.text.rise : 0 }
}

/** Moves every end by the same distance. */
const shift = (ends: End[], by: number) => ends.forEach((end) => (end.offset += by))

function stateRow(item: Item, box: Box, ends: End[]): Row {
  const { last, lead } = stackEnds(ends)
  const top = Math.max(corner, lead)
  const h = ends.length ? Math.max(box.h, top + last + corner) : box.h
  shift(ends, Math.min(Math.max(Math.round((h - last) / 2), top), h - corner - last))
  const titleY = box.titleY + Math.floor((h - box.h) / 2)
  return { item, ends, box: { ...box, h, titleY }, above: 0, below: 0 }
}

/** The end that leaves a choice straight from its tip. */
const middleOf = (ends: End[]) => Math.floor((ends.length - 1) / 2)

function choiceRow(item: Item, box: Box, ends: End[]): Row {
  if (!ends.length) return { item, ends, box, above: 0, below: 0 }
  const { last, lead } = stackEnds(ends)
  shift(ends, box.h / 2 - ends[middleOf(ends)].offset)
  const above = Math.max(0, Math.max(lead, textClear) - ends[0].offset)
  return { item, ends, box, above, below: Math.max(0, ends[0].offset + last + textClear - box.h) }
}

/** The second link at a dot takes the free one of its top and bottom. More than that run together at its right. */
function dotRow(item: Item, box: Box, ends: End[], free: { top: boolean; bottom: boolean }): Row {
  shift(ends, box.h / 2)
  const row = { item, ends, box, above: 0, below: 0 }
  if (ends.length !== 2 || !(free.top || free.bottom)) return row
  const reach = portPitch + 2
  if (free.bottom) ends[1].offset = box.h + reach
  else ends[0].offset = -reach
  return { ...row, [free.bottom ? 'below' : 'above']: reach }
}

/** Links leave a bar downward or upward, and turn to their lanes one after the other, the outermost first. */
function barRow(item: Item, box: Box, ends: End[], free: { top: boolean; bottom: boolean }): Row {
  const ups = ends.filter(({ up }) => up)
  const downs = ends.filter(({ up }) => !up)
  const turn = portPitch + 2
  const upper = stackEnds(ups)
  shift(ups, -turn - upper.last)
  const lower = stackEnds(downs)
  shift(downs, box.h + Math.max(turn, lower.lead + textClear))
  for (const [i, end] of ups.entries()) end.exit = barPitch * (i + Number(!free.top))
  for (const [i, end] of downs.toReversed().entries()) end.exit = barPitch * (i + Number(!free.bottom))
  const last = Math.max(0, ...ends.map(({ exit }) => exit!))
  const above = ups.length ? turn + upper.last + Math.max(upper.lead, textClear) : 0
  const below = downs.length ? downs.at(-1)!.offset - box.h + textClear : 0
  return { item, ends, box: { ...box, w: 2 * barReach + last }, above, below }
}

/** Links that end on a group meet the band above or below what it holds. */
function bandRow(item: Item, ends: End[], style: GroupStyle): Row {
  const { last, lead } = stackEnds(ends)
  const top = Math.max(portPitch, lead)
  shift(ends, top)
  const least = item.type === 'open' ? style.top : style.side
  return { item, ends, above: 0, below: ends.length ? Math.max(least, top + last + portPitch) : least }
}

/** The room between two places, by the link that runs down there. */
function gapFor(link: MeasuredEdge | undefined, touchesMark: boolean) {
  if (link?.text) return gaps.text + link.text.rise
  if (touchesMark) return gaps.mark
  return link ? gaps.plain : gaps.none
}

/** The column's parts and where everything is from top to bottom. */
interface Placed {
  rows: Row[]
  tops: number[]
  boxes: Map<string, Box>
  /** The top and bottom of every group. */
  extents: Map<string, { top: number; bottom: number }>
  /** The middle of the text on each link that runs down. */
  labels: Map<string, Point>
  height: number
}

/** Places the rows from the top down. Links that end at a row decide how high it is, and how far the next one is. */
function placeRows(rows: Row[], middle: number, direct: Map<number, MeasuredEdge>): Placed {
  const placed: Placed = { rows, tops: [], boxes: new Map(), extents: new Map(), labels: new Map(), height: 0 }
  let y = margin
  let parts = 0
  for (const [i, { item, box, above, below }] of rows.entries()) {
    y += above
    placed.tops[i] = y
    if (item.type === 'open') placed.extents.set(item.group.id, { top: y, bottom: y })
    if (box) {
      parts++
      // A bar starts left of the column's middle, and grows to the right with its links.
      const isBarHere = item.type === 'part' && isBar(item.node)
      placed.boxes.set(box.id, { ...box, x: middle - (isBarHere ? barReach : box.w / 2), y })
    }
    y += (box?.h ?? 0) + below
    if (item.type === 'close') placed.extents.get(item.group.id)!.bottom = y
    const next = rows[i + 1]
    if (item.type === 'open' || !next || next.item.type === 'close') continue
    const link = direct.get(parts)
    const isMark = ({ item }: Row) => item.type === 'part' && !!item.node.mark
    const gap = gapFor(link, isMark(rows[i]) || isMark(next))
    if (link?.text) placed.labels.set(link.id, { x: middle, y: y + textDrop })
    y += gap
  }
  placed.height = y + margin
  return placed
}

/** Something a lane has to pass on its right. */
interface Obstacle {
  top: number
  bottom: number
  right: number
}
const overlaps = (a: Pick<Obstacle, 'top' | 'bottom'>, b: Pick<Obstacle, 'top' | 'bottom'>, gap: number) =>
  a.top < b.bottom + gap && b.top < a.bottom + gap

/** The bends of a choice's links between its slope and their own height, the outermost nearest to the choice. */
function fanOf(box: Box, ends: End[]) {
  const middle = middleOf(ends)
  const slope = Math.min(portPitch / 2, 13 / Math.max(1, ends.length - 1 - middle))
  const steps = ends.map((_, i) => (i === middle ? -1 : i < middle ? i : ends.length - 1 - i))
  const bends = steps.map((step) => (step < 0 ? 0 : box.x + box.w + portPitch + lanePitch * step))
  return { exits: ends.map((_, i) => box.y + box.h / 2 + slope * (i - middle)), bends }
}

/** Where a row's ends and their text are. */
function endAreas(row: Row, top: number, right: number) {
  const { box, ends, item } = row
  const isChoice = item.type === 'part' && item.node.mark === 'choice'
  const fan = isChoice && box ? fanOf({ ...box, x: right - box.w, y: top }, ends) : undefined
  const textX = Math.max(right + textGap, ...(fan?.bends ?? []).map((bend) => bend && bend + lanePitch))
  return { fan, textX, reach: Math.max(right, ...(fan?.bends ?? [])) }
}

/** The group that the outline of a place belongs to, or nothing for a part. */
const groupAt = ({ item }: Row): Group | undefined => (item.type === 'part' ? undefined : item.group)

/** Where everything is from left to right, once every lane has its place. */
interface Spread {
  groups: Map<string, Area & { id: string }>
  /** Where the text of each lane starts. */
  texts: Map<Lane, number>
}

/** What the lanes are placed around. */
interface Around {
  view: MeasuredView
  placed: Placed
  lanes: Lane[]
  besides: Beside[]
  column: Area
  style: GroupStyle
  /** Tells whether a link runs down through the top of a group, where its heading would start. */
  isEntered(group: Group): boolean
}

/**
 * Gives every lane its place, the shortest nearest to the parts, and the ones inside a group before those that
 * pass it.
 */
function spreadLanes({ view, placed, lanes, besides, column, style, isEntered }: Around): Spread {
  const { rows, tops, boxes, extents } = placed
  const spread: Spread = { groups: new Map(), texts: new Map() }
  /** `of` is the part or place it belongs to. */
  const obstacles: (Obstacle & { of?: string | number })[] = []
  const done: Lane[] = []
  const middle = column.x + column.w / 2
  const besideOf = (lane: Lane) => besides.find(({ leaves }) => leaves === lane.edge)
  const halfText = (lane: Lane) => (lane.textAt === 'lane' ? textOf(lane.edge)!.w / 2 + textClear : 0)
  /** How far down the drawing a lane goes. */
  function rangeOf(lane: Lane) {
    const ys = [...new Set([lane.start, lane.end])].flatMap((place) =>
      rows[place].ends.filter((end) => end.lane === lane).map(({ offset }) => tops[place] + offset))
    const beside = besideOf(lane)
    if (beside) {
      const { y, h } = boxes.get(beside.state.id)!
      ys.push(lane.forward ? y + h : y)
    }
    return { top: Math.min(...ys), bottom: Math.max(...ys) }
  }
  /** Notes what a row, its links and their text take up. */
  function addRow(place: number, right: number) {
    const { box, ends } = rows[place]
    const { textX, reach } = endAreas(rows[place], tops[place], right)
    const of = place
    if (box) obstacles.push({ of, top: tops[place], bottom: tops[place] + box.h, right: reach })
    for (const { lane, text, offset } of ends) {
      const line = tops[place] + offset
      obstacles.push({ of, top: line, bottom: line, right: reach + (lane.own ? portPitch : 0) })
      if (!text) continue
      spread.texts.set(lane, textX)
      const top = line - textLift - portPitch - text.rise
      obstacles.push({ top, bottom: line - textLift + 4, right: textX + text.w })
    }
  }
  function placeLane(lane: Lane) {
    const range = rangeOf(lane)
    const beside = besideOf(lane)
    const passed = obstacles
      .filter((other) => overlaps(range, other, textClear) && (!beside || other.of !== beside.state.id))
      .map(({ of, right }) => right + ([lane.start, lane.end].includes(of as number) ? portPitch : lanePitch))
    const others = done
      .filter((other) => overlaps(range, rangeOf(other), lanePitch))
      .map((other) => other.x + halfText(other) + lanePitch)
    const text = spread.texts.get(lane)
    const pastText = text === undefined ? 0 : text + textOf(lane.edge)!.w + lanePitch
    lane.x = Math.ceil(Math.max(pastText, ...passed, ...others) + halfText(lane))
    done.push(lane)
    if (!beside) return
    const { x, w } = boxes.get(beside.state.id)!
    lane.x = Math.max(lane.x, x + corner)
    if (lane.x > x + w - corner)
      throw new LayoutError(`The link ${lane.edge.id} misses the state it leaves.`, 'Reduce the number of links.', {
        link: lane.edge.id,
      })
  }
  const levelsIn = (id: string): number =>
    1 + Math.max(0, ...view.groups.filter(({ parent }) => parent === id).map((group) => levelsIn(group.id)))
  function outline(group: Group) {
    const { top, bottom } = extents.get(group.id)!
    const isInside = (area: { top: number; bottom: number }) => area.top >= top && area.bottom <= bottom
    const x = column.x - margin * levelsIn(group.id)
    const heading = isEntered(group) ? middle + textGap : x + style.headingX
    const right = Math.ceil(Math.max(
      column.x + column.w + margin * levelsIn(group.id),
      heading + headingWidth(group, style) + textGap,
      ...obstacles.filter(isInside).map((area) => area.right + margin),
      ...done.filter((lane) => isInside(rangeOf(lane))).map((lane) => lane.x + halfText(lane) + margin),
    ))
    spread.groups.set(group.id, { id: group.id, x, y: top, w: right - x, h: bottom - top })
    obstacles.push({ top, bottom, right })
    for (const [place, row] of rows.entries()) if (groupAt(row) === group) addRow(place, right)
  }
  const inward = lanes.filter(({ own }) => !own).toSorted((a, b) => a.end - a.start - (b.end - b.start))
  /** Places what is in one group, or outside all of them, after the groups in there. */
  function settle(scope: Group | undefined) {
    for (const group of view.groups) if (group.parent === scope?.id) settle(group)
    for (const [place, { item, box }] of rows.entries())
      if (item.type === 'part' && (item.node.group ?? undefined) === scope?.id) {
        const { x, w } = boxes.get(box!.id)!
        addRow(place, x + w)
      }
    for (const { state } of besides) {
      const { x, y, w, h } = boxes.get(state.id)!
      if ((state.group ?? undefined) === scope?.id) obstacles.push({ of: state.id, top: y, bottom: y + h, right: x + w })
    }
    for (const lane of inward) if (lane.scope === scope?.id) placeLane(lane)
    if (scope) outline(scope)
  }
  settle(undefined)
  return spread
}

/** Where a lane's end meets its part, from the outline out to the lane. */
function endPoints({ lane, offset, up, exit }: End, row: Row, top: number, right: number, middle: number): Point[] {
  const { item, box, ends } = row
  const y = top + offset
  if (exit !== undefined) return [{ x: middle + exit, y: up ? top : top + box!.h }, { x: middle + exit, y }]
  if (item.type === 'part' && isDot(item.node) && offset !== box!.h / 2)
    return [{ x: middle, y: offset < 0 ? top : top + box!.h }, { x: middle, y }]
  const { fan } = endAreas(row, top, right)
  const index = ends.findIndex((end) => end.lane === lane && end.up === up)
  if (!fan || !fan.bends[index]) return [{ x: right, y }]
  const [slope, bend] = [fan.exits[index], fan.bends[index]]
  return [{ x: right, y: slope }, { x: bend, y: slope }, { x: bend, y }]
}

/** Measures what stands at one place, as tall as the links at its right need. */
function rowAt(
  item: Item,
  ends: End[],
  view: MeasuredView,
  w: number,
  direct: MeasuredEdge[],
  style: GroupStyle,
): Row {
  if (item.type !== 'part') return bandRow(item, ends, style)
  const { node } = item
  if (!node.mark) return stateRow(item, stateBox(node, view, w), ends)
  const box = markBox(node)
  if (node.mark === 'choice') return choiceRow(item, box, ends)
  const free = { top: !direct.some(({ to }) => to === node.id), bottom: !direct.some(({ from }) => from === node.id) }
  if (isDot(node)) return dotRow(item, box, ends, free)
  return barRow(item, box, ends, free)
}

const stateBox = (node: Part, view: MeasuredView, w: number): Box => {
  const nodes = new Map(view.nodes.map((other) => [other.id, other]))
  return { ...measureState(node, nodes, w, !!view.story), x: 0, y: 0 }
}

function markBox({ id, mark }: Part): Box {
  const size = markSize(mark!, 1, false)
  return { id, x: 0, y: 0, ...size, titleY: 0, lines: [], subtitle: [], detailY: size.h, details: [], rows: [] }
}

/** Stands each state beside its choice. */
function placeBeside(besides: Beside[], placed: Placed, view: MeasuredView, column: Area) {
  for (const { choice, state, enters } of besides) {
    const at = placed.boxes.get(choice.id)!
    const box = stateBox(state, view, Math.max(84, stateWidth(state, !!view.story)))
    const text = textOf(enters)
    const gap = text ? 2 * textGap + text.w + 6 : gaps.mark
    const x = Math.ceil(Math.max(column.x + column.w + portPitch, at.x + at.w + gap))
    placed.boxes.set(state.id, { ...box, x, y: at.y + (at.h - box.h) / 2 })
  }
}

/** The group's outline with its heading at the left, or beside the link that comes in there. */
function titled(group: Group, outline: Area & { id: string }, style: GroupStyle, entered: boolean, middle: number) {
  const width = headingWidth(group, style)
  const left = outline.x + style.headingX
  const headingX = entered && left + width + textGap > middle ? middle + textGap : left
  return { ...outline, headingX, headingY: outline.y + style.headingY, headingWidth: width }
}

/** Finds a place on a lane for its own text, clear of every other link. */
function textOnLane(lane: Lane, points: Point[], others: Area[]): Point {
  const text = textOf(lane.edge)!
  const [top, bottom] = [Math.min(...points.map(({ y }) => y)), Math.max(...points.map(({ y }) => y))]
  const middle = Math.round((top + bottom - text.rise) / 2) + 4
  for (let away = 0; away < (bottom - top) / 2 - portPitch; away += 4)
    for (const y of [middle + away, middle - away]) {
      const area = textArea({ x: lane.x, y }, text)
      const isClear = others.every((other) => area.x >= other.x + other.w + textClear || other.x >= area.x + area.w + textClear ||
        area.y >= other.y + other.h + textClear || other.y >= area.y + area.h + textClear)
      if (isClear) return { x: lane.x, y }
    }
  throw new LayoutError(`The label on ${lane.edge.id} has no clear space.`, 'Shorten the label.', { link: lane.edge.id })
}

/** A finished column, before its links are cut to the outlines they end on. */
export interface Strip {
  view: MeasuredView
  geometry: Omit<Geometry, 'solves'>
  /** The dots whose links run together. */
  shared: Set<string>
}

function arrange(authored: View, width: number, textWidth: number, withBesides: boolean): Strip {
  const view = worded(authored, textWidth)
  const besides = withBesides ? statesBeside(view) : []
  const style = { ...groupStyle(view, true), ...headingRoom }
  const items = inOrder(view, view.nodes.filter((node) => !besides.some(({ state }) => state === node)))
  const { places, direct, lanes } = distribute(view, items, besides)
  const depths = view.groups.map(({ id }) => groupsAround(view.groups, id).length + 1)
  const widths = view.nodes.flatMap((node) => (node.mark ? [] : [stateWidth(node, !!view.story)]))
  const w = 2 * Math.ceil(Math.min(widestState, Math.max(narrowestState, ...widths)) / 2)
  const column = { x: depths.length ? groupMargin + margin * Math.max(...depths) : margin, y: 0, w, h: 0 }
  const middle = column.x + w / 2
  // Text in the middle of the column has the column's own width.
  for (const edge of direct.values()) edge.text = edge.label && sizeOf(wrapBeside(edge.label, narrowestState))
  for (const lane of lanes) placeText(lane, items, places)
  const down = [...direct.values()]
  const rows = items.map((item, place) => rowAt(item, endsAt(place, lanes, besides), view, w, down, style))
  for (const { choice, state, enters } of besides) {
    const row = rows[places.get(choice.id)!.top]
    const reach = Math.ceil((stateBox(state, view, Math.max(84, stateWidth(state, !!view.story))).h - row.box!.h) / 2)
    row.above = Math.max(reach, enters.text ? portPitch + textLift + enters.text.rise - row.box!.h / 2 : 0)
    row.below = reach
  }
  const placed = placeRows(rows, middle, direct)
  placeBeside(besides, placed, view, column)
  const isEntered = (group: Group) => down.some((edge) => {
    const { start, end } = spanOf(edge, places)
    const { top } = places.get(group.id)!
    return start < top && top < end
  })
  const { groups, texts } = spreadLanes({ view, placed, lanes, besides, column, style, isEntered })
  return assemble()

  function assemble(): Strip {
    const areas = new Map<string, Area>([...groups, ...placed.boxes])
    const paths = new Map<string, Point[]>()
    const labels = new Map<string, Point>(placed.labels)
    for (const edge of down) {
      const [from, to] = [areas.get(edge.from)!, areas.get(edge.to)!]
      paths.set(edge.id, [{ x: middle, y: from.y + from.h }, { x: middle, y: to.y }])
    }
    for (const { choice, state, enters } of besides) {
      const [from, to] = [areas.get(choice.id)!, areas.get(state.id)!]
      const y = from.y + from.h / 2
      paths.set(enters.id, [{ x: from.x + from.w, y }, { x: to.x, y }])
      const text = textOf(enters)
      if (text) labels.set(enters.id, { x: from.x + from.w + textGap + text.w / 2, y: y - textLift - text.rise })
    }
    for (const lane of lanes) paths.set(lane.edge.id, laneThrough(lane))
    for (const [lane, x] of texts) {
      const { place, end } = endOf(lane, lane.textAt as 'from' | 'to')
      const text = end.text!
      labels.set(lane.edge.id, { x: x + text.w / 2, y: placed.tops[place] + end.offset - textLift - text.rise })
    }
    for (const lane of lanes) {
      if (lane.textAt !== 'lane') continue
      const others = [...paths].flatMap(([id, points]) => (id === lane.edge.id ? [] : piecesOf(points)))
      labels.set(lane.edge.id, textOnLane(lane, paths.get(lane.edge.id)!, others))
    }
    const outlines = view.groups.map((group) => titled(group, groups.get(group.id)!, style, isEntered(group), middle))
    const routes = view.edges.map((edge) => {
      const at = labels.get(edge.id)
      const label = at ? { ...at, ...(textOf(edge)!.rise && { lines: textOf(edge)!.lines }) } : null
      return { key: edge.id, points: paths.get(edge.id)!, label, distances: [] }
    })
    const boxes = view.nodes.map(({ id }) => placed.boxes.get(id)!)
    const reaches = [
      ...outlines.map((area) => area.x + area.w + groupMargin),
      ...boxes.map((box) => box.x + box.w + margin),
      ...lanes.map((lane) => lane.x + margin),
      ...routes.flatMap(({ label }, i) => (label ? [label.x + textOf(view.edges[i])!.w / 2 + margin] : [])),
    ]
    const geometry = {
      width: Math.max(width, Math.ceil(Math.max(...reaches))),
      height: placed.height,
      boxes,
      groups: outlines,
      routes,
    }
    const shared = new Set(rows.flatMap(({ item, ends }) =>
      item.type === 'part' && isDot(item.node) && ends.length > 1 && ends[0].offset === ends[1].offset ? [item.node.id] : []))
    return { view, geometry, shared }
  }

  function endOf(lane: Lane, side: 'from' | 'to') {
    for (const [place, { ends }] of rows.entries()) {
      const end = ends.find((other) => other.lane === lane && other.side === side)
      if (end) return { place, end }
    }
    throw new Error('A lane without its end: ' + lane.edge.id)
  }

  function laneThrough(lane: Lane): Point[] {
    const beside = besides.find(({ leaves }) => leaves === lane.edge)
    function meets(side: 'from' | 'to'): Point[] {
      if (side === 'from' && beside) {
        const box = placed.boxes.get(beside.state.id)!
        return [{ x: lane.x, y: lane.forward ? box.y + box.h : box.y }]
      }
      const { place, end } = endOf(lane, side)
      const { item, box } = rows[place]
      const own = box && placed.boxes.get(box.id)!
      const right = item.type === 'part' ? own!.x + own!.w : groupRight(item.group.id)
      return endPoints(end, rows[place], placed.tops[place], right, middle)
    }
    if (!lane.own) {
      const [start, finish] = [meets('from'), meets('to')]
      return [...start, { x: lane.x, y: start.at(-1)!.y }, { x: lane.x, y: finish.at(-1)!.y }, ...finish.toReversed()]
    }
    const inner = meets(lane.own === lane.edge.to ? 'from' : 'to')
    const path = [...inner, { x: groupRight(lane.own), y: inner.at(-1)!.y }]
    return lane.own === lane.edge.to ? path : path.reverse()
  }

  function groupRight(id: string) {
    const { x, w } = groups.get(id)!
    return x + w
  }
}

/** Measures a view's text for one width beside the column. */
const worded = (view: View, width: number): MeasuredView => ({
  ...view,
  edges: view.edges.map((edge) => ({ ...edge, text: edge.label && sizeOf(wrapBeside(edge.label, width)) })),
})

/**
 * Stacks the parts in the order they come in.
 *
 * @throws {LayoutError} When the column can't be routed.
 */
export function layoutStrip(authored: View, width: number): Strip {
  let narrowest: Strip | undefined
  let failure: unknown
  for (const textWidth of textWidths) {
    for (const withBesides of statesBeside(authored as MeasuredView).length ? [true, false] : [false]) {
      try {
        const strip = arrange(authored, width, textWidth, withBesides)
        if (strip.geometry.width <= width) return strip
        if (!narrowest || strip.geometry.width < narrowest.geometry.width) narrowest = strip
      } catch (error) {
        if (!(error instanceof LayoutError)) throw error
        failure ??= error
      }
    }
  }
  if (narrowest) return narrowest
  throw failure
}
