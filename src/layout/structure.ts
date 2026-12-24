/** Lays out a state, ER or class diagram: tries the arrangements for its width in order, and takes the first that fits. */
import type { Box, Edge, Geometry, View } from '../contract.js'
import { groupsAround, partsWithin } from '../groups.js'
import { detach, noteLabel, noteRoom, noteSide, placeNotes, planNotes, type WidePlan } from './attached.js'
import { verify, type Allowances } from './clearance.js'
import { labelBranches } from './decisions.mjs'
import { solve } from './engine.mjs'
import { LayoutError } from './error.js'
import type { Arrangement, Attempt } from './fit.js'
import { foldIntoRows } from './folding.js'
import { countLabel, countSide, countWidths } from './join-words.js'
import { inLinkOrder } from './link-order.js'
import { barPitch, markSize, meetOutlines, mostAtOneSide, tipsOf, type Tips } from './marks.js'
import { measureState, nowRoom, stateWidth } from './measure.mjs'
import { groupStyle } from './nesting.js'
import type { Area, MeasuredEdge, MeasuredView } from './own-group.js'
import type { Placer } from './placer.js'
import { portRoom } from './ports.mjs'
import { project } from './project.mjs'
import { inRegionOrder, regionsInset, regionsOf, regionsTop } from './regions.js'
import { layoutStrip } from './strip.js'
import { finishTables, layoutTables } from './table-plans.js'
import { directionAt, type StructurePolicy } from './tree.js'
import { sizeOf, wrapLinkText } from './type.mjs'

/** A column narrower than this is composed like a phone. */
const narrowestArticle = 500
/** From one rank to the next when a mark is in one of them. The engine leaves it everywhere. */
const markGap = 27
/** What a state adds to that on its way to another one, which makes 52. */
const stateRoom = 25
/** Between two links on one side of a state. */
const portPitch = 12
/** How wide a line of link text can be. */
const widestText = 140

type Direction = View['direction']
const isAcross = (direction: Direction) => direction === 'LR' || direction === 'RL'

/** One way to arrange a view. */
interface Plan {
  direction: Direction
  /** Fold the ranks into rows, toward this ratio of width to height. */
  wrap?: number
  /** Fold the ranks into rows around the regions, which the engine can't. */
  fold?: true
  /** The most states side by side. */
  bound?: number
}

/** The arrangements in the order a reader would want them. */
function plansFor({ direction, anyDirection, groups }: View): Plan[] {
  const upright = isAcross(direction) ? 'TB' : direction
  const down = [{ direction: upright }, { direction: upright, bound: 4 }] satisfies Plan[]
  if (!anyDirection && !isAcross(direction)) return down
  const ahead = isAcross(direction) ? direction : 'LR'
  const folded: Plan = groups.some(({ region }) => region)
    ? { direction: ahead, fold: true }
    : { direction: ahead, wrap: 2.5 }
  return [{ direction: ahead }, folded, { direction: ahead, wrap: 1.2 }, ...down]
}

/**
 * The states that need more room behind them, because a link without text goes on from there to another state.
 * The engine spreads the links at a state's sides over that room too, so a state with several links back to itself,
 * or one with the composite state around it, goes without.
 */
function roomyStates({ nodes, edges, groups }: View): Set<string> {
  const states = new Map(nodes.flatMap(({ id, mark, group }, i) => (mark ? [] : [[id, { i, group }] as const])))
  const ahead = edges.filter(({ from, to, label }) => {
    const [source, target] = [states.get(from), states.get(to)]
    return !label && source && target && source.i < target.i && source.group === target.group
  })
  const hasSideLinks = (id: string) => {
    const around = groupsAround(groups, id)
    const back = edges.filter(({ from, to }) => from === id && to === id)
    return back.length > 1 || edges.some(({ from, to }) =>
      (from === id && around.includes(to)) || (to === id && around.includes(from)))
  }
  return new Set(ahead.map(({ from }) => from).filter((id) => !hasSideLinks(id)))
}

function measured(view: View, across: (id: string) => boolean): Box[] {
  const nodes = new Map(view.nodes.map((node) => [node.id, node]))
  return view.nodes.map((node): Box => {
    const beside = across(node.id)
    const links = mostAtOneSide(view, node.id)
    if (node.mark) {
      const size = markSize(node.mark, links, beside)
      const bare = { lines: [], subtitle: [], titleY: 0, detailY: size.h, details: [], rows: [] }
      return { id: node.id, x: 0, y: 0, ...size, ...bare }
    }
    const crowded = portPitch * (links + 1)
    const w = Math.max(stateWidth(node, !!view.story), beside ? 0 : crowded)
    const box = measureState(node, nodes, w, !!view.story)
    // Across, a link back to its own state turns above it and needs no height.
    const atSides = beside ? view.edges.filter(({ from, to }) => from !== to) : view.edges
    const h = Math.max(box.h, beside ? crowded : 0, portRoom(node, atSides, false, beside))
    return { ...box, x: 0, y: 0, h, titleY: box.titleY + Math.floor((h - box.h) / 2) }
  })
}

/** Tells the engine what is particular to a state diagram. */
function policyFor(
  view: MeasuredView,
  direction: Direction,
  tips: Tips,
  notes: WidePlan,
  directionOf: (id: string) => Direction,
): StructurePolicy {
  const marks = new Map(view.nodes.map(({ id, mark }) => [id, mark]))
  const groups = new Set(view.groups.map(({ id }) => id))
  const counts = countWidths(view)
  const spread = { 'elk.portAlignment.default': 'CENTER', 'elk.spacing.individual': 'elk.spacing.portPort:' + barPitch }
  return {
    direction,
    options: { 'elk.layered.cycleBreaking.strategy': 'MODEL_ORDER' },
    gap: markGap,
    ...tips,
    partOptions: (id) => ({
      ...(['fork', 'join'].includes(marks.get(id) ?? '') && spread),
      ...(counts.has(id) && countSide(isAcross(directionOf(id)))),
      ...(notes.stacks.has(id) && noteSide(directionOf(id))),
    }),
    outsideLabel(id) {
      const across = isAcross(directionOf(id))
      const width = counts.get(id)
      return width ? countLabel(width, across) : noteLabel(notes, id, across, stateRoom)
    },
    noteRoom: (id, width) => noteRoom(notes, id, width),
    // The engine leaves a gap on both sides of a text. Without text, an empty one keeps a group's own distance.
    textSize({ from, to, text }: MeasuredEdge, across) {
      // A composite state's link to itself turns at its right, with the text beside it.
      if (text && from === to && groups.has(from)) return { width: text.w + 16, height: 16 + text.rise }
      if (text) return across
        ? { width: Math.max(1, text.w + 44 - 2 * markGap), height: 20 + text.rise }
        : { width: text.w + 6, height: 2 + text.rise }
      const ends = [from, to]
      if (ends.some((end) => groups.has(end)) && !ends.some((end) => marks.get(end))) return { width: 0, height: 0 }
    },
  }
}

/** Gives a box its own size back, inside the room the engine kept for it. */
function shrink(box: Box, own: Box, direction: Direction) {
  if (direction === 'RL') box.x += box.w - own.w
  if (direction === 'BT') box.y += box.h - own.h
  box.w = own.w
  box.h = own.h
}

type Unfinished = Omit<Geometry, 'solves'>

/**
 * Ends every link where it is drawn, and checks the result. Links lose their small steps, unless one then runs
 * into some text.
 *
 * @throws {LayoutError} When something overlaps.
 */
function finish(
  view: MeasuredView,
  geometry: Unfinished,
  across: (id: string) => boolean,
  allowed: Allowances,
  solves: number,
): Geometry {
  function attempt(smooth: boolean): Geometry {
    const drawn = { ...structuredClone(geometry), solves }
    meetOutlines(view, drawn, across, smooth)
    verify(view, drawn, allowed)
    // The renderer starts “Now” after the heading's own text.
    const { now } = groupStyle(view, false)
    for (const group of drawn.groups) if (now?.has(group.id)) group.headingWidth -= nowRoom
    return drawn
  }
  try {
    return attempt(true)
  } catch (error) {
    if (!(error instanceof LayoutError)) throw error
    return attempt(false)
  }
}

/**
 * The parts from the first to the last, each followed by the first one it leads to that isn't placed yet, as far
 * as links allow. Links back count for nothing, so a machine with returns reads from its start like any other.
 */
export function inReadingOrder({ nodes, groups, edges }: View): View['nodes'] {
  const byId = new Map(nodes.map((node) => [node.id, node]))
  const targets = new Set(edges.map(({ to }) => to))
  /** What nothing inside a group leads to, its start first. Without a group, what nothing leads to at all. */
  function entriesOf(group?: string): string[] {
    const parts = group === undefined ? nodes.map(({ id }) => id) : partsWithin(groups, group)
    return parts.filter((id) => {
      const around = [id, ...groupsAround(groups, id)]
      return !around.slice(0, group === undefined ? undefined : around.indexOf(group)).some((end) => targets.has(end))
    }).sort((a, b) => Number(byId.get(b)!.mark === 'start') - Number(byId.get(a)!.mark === 'start'))
  }
  function after(id: string): string[] {
    const ends = [id, ...groupsAround(groups, id)]
    return ends.flatMap((end) => edges.filter(({ from }) => from === end)).flatMap(({ to }) => {
      if (byId.has(to)) return [to]
      const entries = entriesOf(to)
      return entries.length ? entries : partsWithin(groups, to).slice(0, 1)
    })
  }
  /** Lists what can be reached from a part, itself first, without what was seen before. */
  function reach(id: string, seen: Set<string>): string[] {
    if (seen.has(id)) return []
    seen.add(id)
    const later = after(id).toReversed().map((next) => reach(next, seen))
    return [id, ...later.toReversed().flat()]
  }
  const reached = new Set<string>()
  const starts = [...entriesOf(), ...nodes.map(({ id }) => id)].filter((id) => reach(id, reached).length)
  const seen = new Set<string>()
  // The last start goes first, so what several of them lead to comes after all of them.
  const order = starts.toReversed().map((id) => reach(id, seen)).toReversed().flat().map((id) => byId.get(id)!)
  // The first of a group's parts can come before what leads into the group.
  return inRegionOrder(groups.length ? inLinkOrder({ nodes: order, groups, edges }) : order, groups)
}

/** How often the engine runs to find how high the notes under a heading get. */
const mostPasses = 3

/** Draws a view one way. The result can be wider than the page. */
async function arrange(
  authored: MeasuredView,
  width: number,
  plan: Plan,
  solves: number,
  folded: MeasuredView,
  place: Placer,
): Promise<Geometry> {
  const { bare, notes } = detach(folded)
  let planned = planNotes(notes, bare.groups)
  for (let pass = 1; ; pass++) {
    const { heights } = planned
    const { geometry, needed, finished } = await arrangeOnce(authored, bare, width, plan, planned, place)
    const isOff = (by: (id: string, height: number) => boolean) => [...needed].some(([id, height]) => by(id, height))
    const isTight = !isOff((id, height) => height !== heights.get(id))
    const isLast = pass === mostPasses
    if (isTight || (isLast && !isOff((id, height) => height > heights.get(id)!))) return finished(geometry, solves)
    if (isLast) throw new LayoutError('A note has too little room.', 'Shorten the note or move it to a state.')
    planned = { ...planned, heights: needed }
  }
}

/** Runs the engine once. */
async function arrangeOnce(
  authored: MeasuredView,
  view: MeasuredView,
  width: number,
  plan: Plan,
  notes: WidePlan,
  place: Placer,
) {
  const { direction, wrap, bound } = plan
  const tips = tipsOf(view)
  const at = directionAt(view, direction)
  const across = (id: string) => isAcross(at(id))
  const own = measured(view, across)
  const roomy = roomyStates(view)
  const boxes = own.map((box) => {
    if (!roomy.has(box.id)) return box
    return across(box.id) ? { ...box, w: box.w + stateRoom } : { ...box, h: box.h + stateRoom }
  })
  const structure = policyFor(view, direction, tips, notes, at)
  const engine = { compact: true, plain: !view.story, gap: markGap, tall: 0, layered: !!bound }
  const policy = { ...engine, across: isAcross(direction), bound, wrap, structure }
  const graph = await solve(view, boxes, policy, place)
  let needed = new Map<string, number>()
  const geometry: Unfinished = project(view, boxes, graph, width, undefined, true, notesFor)
  for (const [i, box] of own.entries()) shrink(geometry.boxes[i], box, at(box.id))
  const choices = new Set(view.nodes.filter(({ mark }) => mark === 'choice').map(({ id }) => id))
  labelBranches(geometry, view, choices)
  const finished = (drawn: Unfinished, solves: number) => {
    const nodes = drawn.boxes.map(({ id }) => authored.nodes.find((node) => node.id === id)!)
    return finish({ ...authored, nodes }, drawn, across, { isShared: tips.isShared }, solves)
  }
  return { geometry, needed, finished }

  function notesFor(placed: Box[], groups: Geometry['groups'], links: Area[]): Box[] {
    const states = new Map(placed.map((box, i) => {
      const state = { ...box }
      shrink(state, own[i], at(box.id))
      return [box.id, state]
    }))
    const style = groupStyle(view, false)
    const bands = new Map(groups.map(({ id, x, y, w }) => {
      const [side, top] = regionsOf(view.groups, id).length ? [regionsInset, regionsTop] : [style.side, style.top]
      return [id, { x: x + side, y: y + top, w: w - 2 * side }]
    }))
    const result = placeNotes(notes, { states, bands, links, directionAt: at })
    needed = result.needed
    return result.boxes
  }
}

/** From here on, bounding the ranks takes the engine seconds, and it seldom gets the drawing to fit. */
const mostCrossings = 300

/** How many ranks of a drawing that goes down its links pass in all, which is what bounding the ranks costs. */
function crossings({ edges }: View, { boxes }: Geometry) {
  const ranks = [...new Set(boxes.map(({ y }) => y))].sort((a, b) => a - b)
  const rankOf = new Map(boxes.map(({ id, y }) => [id, ranks.indexOf(y)]))
  return edges.reduce((sum, { from, to }) => sum + Math.abs((rankOf.get(to) ?? 0) - (rankOf.get(from) ?? 0)), 0)
}

/** What a drawing across was too wide by, for the author to act on. */
function attemptOf(view: View, geometry: Geometry, wrapped: boolean): Attempt {
  const nodes = new Map(view.nodes.map((node) => [node.id, node]))
  const states = wrapped ? [] : geometry.boxes.filter(({ id }) => !nodes.get(id)!.mark && !nodes.get(id)!.attached)
  const widthOf = (id: string, extra: object) => stateWidth({ ...nodes.get(id)!, ...extra }, !!view.story)
  const texts = (view as MeasuredView).edges.flatMap(({ text }) => (text ? [text.w] : []))
  const unlabeledGap = markGap + stateRoom
  return {
    width: geometry.width,
    parts: states.map(({ id, x, w }) => {
      return { id, x, w, natural: widthOf(id, {}), least: widthOf(id, { label: '', subtitle: '' }) }
    }),
    gap: wrapped ? unlabeledGap : Math.max(unlabeledGap, ...texts.map((w) => w + 44)),
    unlabeledGap,
  }
}

function inOneColumn(authored: View, width: number): Arrangement {
  if (authored.type === 'er' || authored.type === 'class') {
    const geometry = layoutStrip(authored, width, ({ view, geometry }) => finishTables(view, geometry, 0))
    return { geometry, across: false, dense: false }
  }
  const ordered = { ...authored, nodes: inReadingOrder(authored) }
  const geometry = layoutStrip(ordered, width, ({ view, geometry, shared }) => {
    const allowed = { onOwnLink: true, isShared: (id: string) => shared.has(id) }
    return finish(view, geometry, () => false, allowed, 0)
  })
  return { geometry, across: false, dense: false }
}

/**
 * Tries the arrangements for a width in order.
 *
 * @throws {LayoutError} When no arrangement can draw this view.
 */
export async function layoutStructure(authored: View, width: number, place: Placer): Promise<Arrangement> {
  if (width < narrowestArticle) return inOneColumn(authored, width)
  if (authored.type === 'er' || authored.type === 'class') {
    const { geometry, ...found } = await layoutTables(authored, width, place)
    if (geometry && geometry.width <= width) return { ...found, geometry }
    const column = inOneColumn(authored, width)
    // A few tables under each other are easier to read than a page that scrolls sideways. Many are not.
    const isShort = column.geometry.width <= width && column.geometry.height <= width
    return geometry && !isShort ? { ...found, geometry } : { ...column, sideways: found.sideways }
  }
  const textOf = ({ label }: Edge) => label && sizeOf(wrapLinkText(label, widestText))
  const edges = authored.edges.map((edge) => ({ ...edge, text: textOf(edge) }))
  const view: MeasuredView = { ...authored, nodes: inReadingOrder(authored), edges }
  let narrowest: Arrangement | undefined
  let sideways: Attempt | undefined
  let down: Geometry | undefined
  let solves = 0
  let inOneRow: Geometry | undefined
  for (const plan of plansFor(authored)) {
    if (plan.bound && down && crossings(view, down) > mostCrossings) break
    const folded = plan.fold ? inOneRow && foldIntoRows(view, inOneRow, width) : view
    if (!folded) continue
    try {
      const geometry = await arrange(view, width, plan, ++solves, folded, place)
      const across = isAcross(plan.direction)
      if (geometry.width <= width) return { geometry, across, dense: false, sideways }
      if (!across) down = geometry
      inOneRow ??= geometry
      if (across && !(sideways && sideways.width <= geometry.width))
        sideways = attemptOf(view, geometry, !!plan.wrap || !!plan.fold)
      if (!narrowest || geometry.width < narrowest.geometry.width) narrowest = { geometry, across, dense: false }
    } catch (error) {
      if (!(error instanceof LayoutError)) throw error
    }
  }
  // The engine finds no room for some text that a column always has.
  return { ...(narrowest ?? inOneColumn(authored, width)), sideways }
}
