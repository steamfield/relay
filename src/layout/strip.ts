/**
 * Stacks a drawing in one column for a phone. A link to the next part runs down the middle. Every other one
 * leaves the right of its part, with its text there, and runs in a lane further right.
 */
import type { Box, Geometry, Group, Part, Point, Route, View } from '../contract.js'
import { groupsAround } from '../groups.js'
import { detach, phoneStack, stackNotes } from './attached.js'
import { inOrder, placesOf, spanOf, type Item, type Places } from './column-lanes.js'
import { LayoutError } from './error.js'
import { markSize } from './marks.js'
import { openingWidth, stateWidth, storyWordWidth, wrapBeside } from './measure.mjs'
import { groupStyle, headingWidth, ownGroup, type GroupStyle } from './nesting.js'
import { piecesOf } from './areas.js'
import type { Area, MeasuredEdge, MeasuredView } from './measured.js'
import { acrossRegions } from './region-links.js'
import { regionStyle } from './regions.js'
import { tableWidth } from './rows.js'
import { endPoints, lanePitch, spreadLanes } from './strip-lanes.js'
import { inNarrowerClasses } from './strip-narrow.js'
import {
  corner, endsAt, gaps, isDot, margin, narrowestState, placeRows, portPitch, rowAt, stateBox, textClear, textGap,
  textLift, textOf, widestState, withNotes, withNotesInside, type Beside, type Lane, type Placed,
  type Row,
} from './strip-rows.js'
import {
  besideTables, directEnds, laneTexts, tableColumn, tableReads, tableRowAt, tableSpacing, tableTextWidths, wordDirect, wordLanes,
} from './strip-tables.js'
import { sizeOf, textArea } from './type.mjs'

/** How wide a line of text beside a part can be, from the most readable to the least. */
const textWidths = [96, 72]
/** The widest state that can stand beside a choice. */
const widestBeside = 128
/** From the edge of the drawing to an outermost group. */
const groupMargin = 2
/** A heading a little lower than a flowchart's, clear of a link that ends on the outline above it. */
const headingRoom = { headingY: 21, top: 34 }

/** Finds the states that can stand beside the choice that leads to them, because nothing else does. */
function statesBeside({ nodes, groups, edges, story }: MeasuredView, notes: Map<string, Part[]>): Beside[] {
  return nodes.flatMap((choice): Beside[] => {
    if (choice.mark !== 'choice') return []
    const out = edges.filter(({ from }) => from === choice.id)
    if (out.length !== 2 || edges.filter(({ to }) => to === choice.id).length > 1) return []
    for (const enters of out.toReversed()) {
      const state = nodes.find(({ id, mark, group }) => id === enters.to && !mark && group === choice.group)
      if (!state || notes.has(state.id) || stateWidth(state, !!story) > widestBeside) continue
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
function distribute(view: MeasuredView, items: Item[], besides: Beside[], notes: Map<string, Part[]>) {
  const places = placesOf(items)
  // What leaves a state beside a choice starts at the height of the choice.
  for (const { choice, state } of besides) places.set(state.id, places.get(choice.id)!)
  const isPart = ({ type }: Item) => type === 'part'
  const partsUntil = (place: number) => items.slice(0, place + 1).filter(isPart).length
  // Leave the top clear for a group's notes and keep the headings of its regions aligned.
  const blocksEntry = (item: Item) => item.type === 'open' && (item.group.region || notes.has(item.group.id))
  const besideLinks = new Set(besides.map(({ enters }) => enters))
  const isBeside = (id: string) => besides.some(({ state }) => state.id === id)
  const direct = new Map<number, MeasuredEdge>()
  const lanes: Lane[] = []
  for (const edge of view.edges) {
    if (besideLinks.has(edge)) continue
    const own = ownGroup(view.groups, edge)
    const onItself = edge.from === edge.to ? places.get(edge.from)!.top : undefined
    const { start, end, forward } =
      onItself === undefined ? spanOf(edge, places) : { start: onItself, end: onItself, forward: false }
    // Words at both ends say how to read a link between tables, so it can go up as well.
    const goesOn = forward || (isTables(view) && edge.from !== edge.to)
    const passed = items.slice(start + 1, end)
    const between = passed.some((item) => isPart(item) || blocksEntry(item)) || acrossRegions(view.groups, edge) !== undefined
    const gap = partsUntil(start)
    if (goesOn && !own && !between && !direct.has(gap) && !isBeside(edge.from)) {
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

/**
 * Measures a state beside a choice, from the left of the drawing. Its link goes down from it past everything else,
 * so it is as wide as it can be when there are notes to pass.
 */
function besideBox({ state, enters, leaves }: Beside, view: MeasuredView, column: Area, hasNotes: boolean): Box {
  const text = textOf(enters)
  const gap = text ? 2 * textGap + text.w + 6 : gaps.mark
  const choiceRight = column.x + column.w / 2 + markSize('choice', 1, false).w / 2
  const x = Math.ceil(Math.max(column.x + column.w + portPitch, choiceRight + gap))
  const w = leaves && hasNotes ? widestBeside : Math.max(84, stateWidth(state, !!view.story))
  return { ...stateBox(state, view, w), x }
}

/** Stands each state beside its choice. */
function placeBeside(besides: Beside[], placed: Placed, boxOf: (beside: Beside) => Box) {
  for (const beside of besides) {
    const at = placed.boxes.get(beside.choice.id)!
    const box = boxOf(beside)
    placed.boxes.set(beside.state.id, { ...box, y: at.y + (at.h - box.h) / 2 })
  }
}

/** The group's outline with its heading at the left, or beside the link that comes in there. */
function titled(group: Group, outline: Area & { id: string }, around: GroupStyle, entered: boolean, middle: number) {
  const style = regionStyle(group, around)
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

/** What a column is made from. */
interface Contents {
  /** Without the attached notes. */
  view: View
  notes: Map<string, Part[]>
  /** How wide its tables are. */
  tables: number
  /** How wide the notes of each composite state can be, once that is known. */
  noteWidths: Map<string, number>
  /** What the notes of states leave free at the right, beside the lanes that pass them. */
  spare: number
}

/**
 * Tables stand at the left, so room to their right would only make a small screen scroll. This is what the smallest
 * screens have, and it's enough for the legend.
 */
const narrowestTables = 288

/** Tables stand in the same kind of column as states, with other sizes and with words at the ends of links. */
const isTables = ({ type }: View | MeasuredView) => type === 'er' || type === 'class'

/** The column of a state diagram, as wide as its widest state and the text between two of them need. */
function stateColumn(view: MeasuredView, down: MeasuredEdge[], x: number) {
  const states = view.nodes.flatMap((node) => (node.mark ? [] : [stateWidth(node, !!view.story)]))
  const downTexts = down.map((edge) => textOf(edge)?.w ?? 0)
  const words = view.story ? view.nodes.filter((node) => !node.mark).map(storyWordWidth) : []
  const least = Math.max(narrowestState, ...downTexts, ...view.nodes.map(openingWidth), ...words)
  const w = 2 * Math.ceil(Math.max(least, Math.min(widestState, Math.max(...states))) / 2)
  return { column: { x, y: 0, w, h: 0 }, middle: x + w / 2 }
}

function arrange(contents: Contents, width: number, textWidth: number, withBesides: boolean): Strip {
  const { notes, tables, noteWidths, spare } = contents
  const view = worded(contents.view, textWidth)
  const besides = withBesides ? statesBeside(view, notes) : []
  const style = { ...groupStyle(view, true), ...headingRoom }
  const ranked = view.nodes.filter((node) => !besides.some(({ state }) => state === node))
  if (view.type === 'class') ranked.sort((a, b) => Number(a.shape === 'note') - Number(b.shape === 'note'))
  const items = inOrder(view, ranked)
  const { places, direct, lanes } = distribute(view, items, besides, notes)
  const depths = view.groups.map(({ id }) => groupsAround(view.groups, id).length + 1)
  // Text in the middle of the column has the column's own width, and a very long one makes the column wider.
  for (const edge of direct.values()) edge.text = edge.label && sizeOf(wrapBeside(edge.label, narrowestState))
  const down = [...direct.values()]
  const goesUp = (edge: MeasuredEdge) => !spanOf(edge, places).forward
  const hasTables = isTables(view)
  const left = depths.length ? groupMargin + margin * Math.max(...depths) : undefined
  if (hasTables) wordDirect(down, (edge) => view.type === 'er' && goesUp(edge))
  const { column, middle } = hasTables ? tableColumn(view.nodes, tables, down, left) : stateColumn(view, down, left ?? margin)
  if (hasTables) {
    wordLanes(lanes, textWidth, besideTables(width, column), view.type === 'er')
  }
  const { w } = column
  const boxOf = (beside: Beside) => besideBox(beside, view, column, notes.size > 0)
  for (const lane of lanes) placeText(lane, items, places)
  const passes = (place: number) => down.some((edge) => {
    const { start, end } = spanOf(edge, places)
    return start < place && place < end
  })
  const rows = items.map((item, place) => {
    const ends = endsAt(place, lanes, besides)
    if (hasTables) return noted(tableRowAt(item, tables, ends, style, passes(place)), place)
    return noted(rowAt(item, ends, view, w, down, style), place)
  })
  for (const beside of besides) {
    const { choice, enters } = beside
    const row = rows[places.get(choice.id)!.top]
    const reach = Math.ceil((boxOf(beside).h - row.box!.h) / 2)
    row.above = Math.max(reach, enters.text ? portPitch + textLift + enters.text.rise - row.box!.h / 2 : 0)
    row.below = reach
  }
  const spacing = hasTables ? tableSpacing(column.x, goesUp, view.type === 'class') : undefined
  const placed = placeRows(rows, middle, direct, spacing)
  placeBeside(besides, placed, boxOf)
  const isEntered = (group: Group) => down.some((edge) => {
    const { start, end } = spanOf(edge, places)
    const { top } = places.get(group.id)!
    return start < top && top < end
  })
  const { counts, groups, texts } = spreadLanes({ view, placed, lanes, besides, column, middle, style, isEntered })
  return assemble()

  /** Adds the notes of a state or a composite state to its place. */
  function noted(row: Row, place: number): Row {
    const { item, box, ends } = row
    const own = item.type === 'close' ? undefined : notes.get(item.type === 'part' ? item.node.id : item.group.id)
    if (!own) return row
    if (item.type !== 'part') return withNotesInside(row, stackNotes(own, noteWidths.get(item.group.id) ?? w))
    if (hasTables) {
      const exit = down.some((edge) => spanOf(edge, places).start === place) ? middle : undefined
      return withNotes(row, phoneStack(own, {
        state: { x: column.x, y: 0, w, h: box!.h }, right: column.x + w, isTaken: true, exit,
      }))
    }
    const levels = groupsAround(view.groups, item.node.id).length
    const passing = lanes.filter(({ start, end }) => start < place && place < end)
    const leaving = new Set(ends.map(({ lane }) => lane)).size
    const edge = levels ? groupMargin + margin * levels : margin
    // The link of a state beside a choice comes down from that state, so it can't go further right than that.
    const above = besides.filter(({ leaves }) => passing.some((lane) => lane.edge === leaves)).map(boxOf)
    const last = Math.min(...above.map((box) => box.x + box.w - corner))
    return withNotes(row, phoneStack(own, {
      state: { x: column.x, y: 0, w, h: box!.h },
      right: Math.min(width - edge - spare, last - margin * levels) - lanePitch * (passing.length + leaving),
      isTaken: ends.length > 0,
      ...(down.some(({ from }) => from === item.node.id) && { exit: middle }),
    }))
  }

  /** Where the notes are in the drawing. */
  function placedNotes(): Box[] {
    return rows.flatMap(({ item, notes: own = [] }, place) => {
      const left = item.type === 'part' ? 0 : groups.get(item.group.id)!.x + margin
      return own.map((box) => ({ ...box, x: left + box.x, y: placed.tops[place] + box.y }))
    })
  }

  function assemble(): Strip {
    const areas = new Map<string, Area>([...groups, ...placed.boxes])
    const paths = new Map<string, Point[]>()
    const labels = new Map<string, Point>(placed.labels)
    for (const edge of down) {
      const [upper, lower] = goesUp(edge) ? [edge.to, edge.from] : [edge.from, edge.to]
      const { y, h } = areas.get(upper)!
      const path = [{ x: middle, y: y + h }, { x: middle, y: areas.get(lower)!.y }]
      paths.set(edge.id, upper === edge.from ? path : path.reverse())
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
    const words = new Map<string, Pick<Route, 'ends' | 'reads'>>()
    if (hasTables) {
      for (const edge of down) {
        const points = paths.get(edge.id)!
        const up = goesUp(edge)
        const upper = rows[spanOf(edge, places).start]
        // The wire leaves the class itself. Its words start below the last note.
        const ends = directEnds(edge, points)
        const top = ends.ends?.[up ? 'to' : 'from']
        if (top && upper.notes) top.y += upper.below
        words.set(edge.id, { ...ends, ...tableReads(edge, view.type === 'er' && up && 'up') })
      }
      for (const lane of lanes) {
        const { label, ...ends } = laneTexts(lane, paths.get(lane.edge.id)!, (side) => endOf(lane, side).end.up)
        if (label) labels.set(lane.edge.id, label)
        words.set(lane.edge.id, ends)
      }
    }
    for (const lane of lanes) {
      if (lane.textAt !== 'lane') continue
      const others = [...paths].flatMap(([id, points]) => (id === lane.edge.id ? [] : piecesOf(points)))
      labels.set(lane.edge.id, textOnLane(lane, paths.get(lane.edge.id)!, [...others, ...counts.values()]))
    }
    const outlines = view.groups.map((group) => titled(group, groups.get(group.id)!, style, isEntered(group), middle))
    const routes = view.edges.map((edge) => {
      const at = labels.get(edge.id)
      const label = at ? { ...at, ...(textOf(edge)!.rise && { lines: textOf(edge)!.lines }) } : null
      return { key: edge.id, points: paths.get(edge.id)!, label, distances: [], ...words.get(edge.id) }
    })
    const boxes = [...view.nodes.map(({ id }) => placed.boxes.get(id)!), ...placedNotes()]
    const reaches = [
      ...outlines.map((area) => area.x + area.w + groupMargin),
      ...boxes.map((box) => box.x + box.w + margin),
      ...lanes.map((lane) => lane.x + margin),
      ...Array.from(counts.values(), (area) => area.x + area.w + margin),
      ...routes.flatMap(({ label }, i) => (label ? [label.x + textOf(view.edges[i])!.w / 2 + margin] : [])),
    ]
    const geometry = {
      width: Math.max(hasTables ? Math.min(width, narrowestTables) : width, Math.ceil(Math.max(...reaches))),
      height: placed.height,
      boxes,
      groups: outlines,
      routes,
    }
    const shared = new Set(rows.flatMap(({ item, ends }) =>
      item.type === 'part' && isDot(item.node) && ends.length > 1 && ends[0].offset === ends[1].offset ? [item.node.id] : []))
    return { view: { ...view, nodes: [...view.nodes, ...rows.flatMap(notesAt)] }, geometry, shared }
  }

  /** The notes at a place, in the order they are drawn. */
  function notesAt({ item, notes: own = [] }: Row) {
    const all = item.type === 'part' ? notes.get(item.node.id) : notes.get(item.group.id)
    return own.map(({ id }) => all!.find((note) => note.id === id)!)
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

/** How often notes get narrower for the lanes that have to pass them. */
const mostPasses = 4

/** Arranges the column again until the notes fit: only a finished one says how wide it is and where its lanes run. */
function arrangeNotes(contents: Omit<Contents, 'noteWidths' | 'spare'>, ...rest: [number, number, boolean]): Strip {
  const { view, notes } = contents
  const isNoted = view.groups.some(({ id }) => notes.has(id))
  let spare = 0
  let best: Strip | undefined
  for (let pass = 1; pass <= mostPasses; pass++) {
    let strip = arrange({ ...contents, noteWidths: new Map(), spare }, ...rest)
    // The notes of a composite state go all the way across it.
    if (isNoted) {
      const noteWidths = new Map(strip.geometry.groups.map(({ id, w }) => [id, w - 2 * margin]))
      strip = arrange({ ...contents, noteWidths, spare }, ...rest)
    }
    if (!best || strip.geometry.width < best.geometry.width) best = strip
    const over = strip.geometry.width - rest[0]
    if (over <= 0 || !notes.size || isTables(view)) break
    spare += over
  }
  return best!
}

/**
 * Tries each column until one fits with its links cut to the outlines and checked.
 *
 * @throws {LayoutError} When the column can't be routed.
 */
export function layoutStrip(authored: View, width: number, finish: (strip: Strip) => Geometry): Geometry {
  const { bare: view, notes } = detach(authored)
  let narrowest: Geometry | undefined
  let redraw: ((tables: number) => Geometry) | undefined
  let failure: unknown
  const widths = isTables(view) ? tableTextWidths : textWidths
  // Only ER labels need a second pass to make room for a reading arrow.
  for (const textWidth of view.type === 'class' ? [widths[0]] : widths) {
    for (const withBesides of statesBeside(view as MeasuredView, notes).length ? [true, false] : [false]) {
      const draw = (tables: number) => finish(arrangeNotes({ view, notes, tables }, width, textWidth, withBesides))
      try {
        const drawing = draw(tableWidth)
        if (drawing.width <= width) return drawing
        if (!narrowest || drawing.width < narrowest.width) [narrowest, redraw] = [drawing, draw]
      } catch (error) {
        if (!(error instanceof LayoutError)) throw error
        failure ??= error
      }
    }
  }
  if (!narrowest) throw failure
  return (view.type === 'class' && inNarrowerClasses(authored.nodes, narrowest, width, redraw!)) || narrowest
}
