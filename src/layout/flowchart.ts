/** Fit an authored view into a measured article slot without scaling its type. */
import type { Content, Geometry, Group, Part, View } from '../contract.js'
import { circular } from '../outline.js'
import { LayoutError } from './error.js'
import type { Arrangement, Attempt } from './fit.js'
import { plans, roomier, tooLong, type Plan } from './flowchart-plans.js'
import { sheetsOf, sizeOf, wordWidth, wrapLinkText } from './type.mjs'
import { measure, naturalWidth, textWidth } from './measure.mjs'
import type { MeasuredEdge, MeasuredView } from './measured.js'
import type { Placer } from './placer.js'
import { portRoom, spreadWidth } from './ports.mjs'
import { solve } from './engine.mjs'
import { project } from './project.mjs'
import { finish, type TracedGeometry } from './terminals.js'
import { stack } from './stack.mjs'
import { column } from './column.js'
import { ownGroupLinks, usesGroupTree } from './nesting.js'
import { readsAcross } from './tree.js'
import { ranks } from './ranks.js'
import { hasWideLabeledFan, isLarge, isTooSlowToCompare, withinReach } from './size.js'
import { tallest } from './trim.mjs'

/** The smallest space between columns that every link label fits in. */
function leastGap(view: MeasuredView, { compact, tight }: Plan): number {
  return Math.max(
    tight ? 36 : compact ? 56 : 76,
    ...view.edges.map((e) => (e.text ? e.text.w + 44 : 0)),
  )
}

/** Choose the space between ranks from what has to be drawn in it. */
function rankGap(view: MeasuredView, rows: Part[][] | null, room: number, { compact, across, tight }: Plan): number {
  if (!across) return tight ? 34 : compact || !view.story ? 44 : 54
  const least = leastGap(view, { compact, tight })
  if (tight) return least
  // Stories need room for messages between ranks. Plain drawings read better with their boxes close.
  const widest = view.story ? (view.groups.length ? 260 : 144) : view.groups.length ? 140 : 88
  return Math.max(least, Math.min(widest, rows ? Math.floor(room / Math.max(1, rows.length - 1)) : 140))
}

const groupOf = (view: MeasuredView, id: string) => view.groups.find((group) => group.nodes.includes(id))

/** Allow the heading to occupy a clear interval between adjacent entering ports. */
const headingWidth = (group?: Group, snug?: boolean): number => (group ? textWidth(group.label) + (snug ? 2 : 4) : 0)

/** The width a part would like. A group's title sits above its parts, so they are as wide as it, except circles. */
function preferred(
  node: Part,
  group: Group | undefined,
  nodes: Map<string, Part>,
  { compact, tight, snug, split }: Plan,
): number {
  const own: number = naturalWidth(node, nodes, compact, tight, snug, split)
  return circular(node.shape) ? own : Math.max(headingWidth(group, snug), own)
}

/**
 * Sizes the parts for a plan, and says what the engine needs to know about them.
 *
 * @param cache - The parts measured so far, by their width.
 * @throws {LayoutError} When a part has no room for its words.
 */
function shape(
  view: MeasuredView,
  slot: number,
  rows: Part[][] | null,
  { compact, across = false, tight, snug, split = compact && !tight, cap = Infinity }: Plan,
  cache: Map<string, Content>,
) {
  const nodes = new Map(view.nodes.map((n) => [n.id, n]))
  const tree = usesGroupTree(view)
  const own = ownGroupLinks(view)
  // A link between a group and its own part takes no place among the others at that part.
  const links = view.edges.filter((edge) => !own.has(edge.id))
  const acrossAt = tree ? readsAcross(view, across) : () => across
  // In a tree the group itself is as wide as its title.
  const titled = (id: string) => (tree ? undefined : groupOf(view, id))
  const byRow = across && rows
  const fixed = !!byRow && !view.groups.length
  const layer = new Map<string, number>()
  let expected = 20
  const boxes = (byRow || view.nodes.map((n) => [n])).flatMap((row, r) => {
    const natural = (n: Part) => {
      const wanted = preferred(n, titled(n.id), nodes, { compact, tight, snug, split })
      // Without the title to widen it, a queue could be too narrow for a word.
      return tree && n.shape !== 'diamond' ? Math.max(wanted, wordWidth(n, snug)) : wanted
    }
    // A circle keeps its own size, so it neither takes the width of its column nor sets it for the others.
    const plates = row.filter((n) => !circular(n.shape))
    const uniform = Math.max(0, ...plates.map(natural))
    const limit = Math.max(
      cap,
      ...row.map((n) =>
        sheetsOf(n) + (n.shape === 'diamond'
          ? naturalWidth(n, nodes, compact, tight, snug, split)
          : n.rows.length
            ? 226
            : n.status
              ? 124
              : n.inside
                ? 116
                : tight
                  ? 84
                  : 96),
      ),
    )
    // A column can grow for a whole word while its peers still fit beside it.
    const peers = rows?.find((peer) => peer.includes(row[0]))!.length ?? 1
    const room = Math.floor((slot - 42 * (peers - 1)) / peers)
    const words = Math.max(...row.map((n) => (n.shape === 'diamond' ? 0 : wordWidth(n, snug))))
    const widest = words <= room ? Math.max(limit, words) : limit
    const spread = (n: Part): number => spreadWidth(n, links, acrossAt(n.id))
    const plate = Math.max(Math.min(uniform, widest), ...plates.map(spread))
    const widthOf = (n: Part) => (circular(n.shape) ? Math.max(Math.min(natural(n), widest), spread(n)) : plate)
    const width = Math.max(...row.map(widthOf))
    if (tight && !split && words > width)
      throw new LayoutError('A narrow column would split a word.', 'Widen the diagram or shorten the name.')
    expected += width
    const measured = row.map((n) => {
      layer.set(n.id, r)
      const own = widthOf(n)
      const key = n.id + ':' + own + (snug ? ':snug' : '')
      if (!cache.has(key)) cache.set(key, measure(n, nodes, own, snug))
      return { ...cache.get(key)! }
    })
    const heightOf = (b: Content) => Math.max(b.h, portRoom(nodes.get(b.id)!, links, fixed, acrossAt(b.id)))
    const h = Math.max(...measured.filter((b) => !circular(nodes.get(b.id)!.shape)).map(heightOf))
    for (const b of measured) {
      const node = nodes.get(b.id)!
      if (circular(node.shape) || node.shape === 'pill') {
        const height = heightOf(b)
        const shift = (height - b.h) / 2
        b.w = Math.max(b.w, height)
        b.h = height
        b.titleY += shift
        b.detailY += shift
        if (b.ownerLines) b.ownerY! += shift
        continue
      }
      if (node.shape === 'note' || (!view.story && !b.rows.length && !b.subtitle.length && !node.inside))
        b.titleY += (h - b.h) / 2
      b.h = h
    }
    return measured
  })
  const ordered = !!byRow
  const gap = rankGap(view, byRow ? rows : null, slot - expected, { compact, across, tight })
  const tall = tallest(view.edges)
  return { boxes, policy: { fixed, layer, ordered, across, gap, compact, tight, tall, plain: !view.story } }
}

function arrangeEdges(view: MeasuredView, plan: Plan): MeasuredEdge[] {
  if (plan.reverse) return view.edges.toReversed()
  if (plan.weighted) return view.edges.toSorted((a, b) => Number(b.heavy) - Number(a.heavy))
  return view.edges
}

/** Turns a drawing over when its author asked for right to left, or for upward. */
function orient(view: MeasuredView, geometry: TracedGeometry, across: boolean): void {
  const horizontal = view.direction === 'RL' && across
  if (!horizontal && view.direction !== 'BT') return
  const axis = horizontal ? 'x' : 'y'
  const span = horizontal ? 'w' : 'h'
  const size = horizontal ? geometry.width : geometry.height
  for (const b of [...geometry.boxes, ...geometry.groups]) b[axis] = size - b[axis] - b[span]
  for (const g of geometry.groups) {
    if (horizontal) g.headingX = size - g.headingX - g.headingWidth
    else g.headingY = g.y + g.h - 12
  }
  for (const [i, r] of geometry.routes.entries()) {
    for (const point of r.points) point[axis] = size - point[axis]
    const { text } = view.edges[i]
    if (r.label && text) r.label[axis] = size - r.label[axis] + (horizontal ? 0 : 8 - text.rise)
  }
}

/** How wide a line of link text can be in the wide drawing. */
const wideText = 140
/** What a phone has beside its parts, from the most readable to the least. */
const narrowText = [120, 108, 96]

/** Gives every link its text, wrapped to a width. */
const worded = (view: View, width: number): MeasuredView => ({
  ...view,
  edges: view.edges.map((edge) => ({ ...edge, text: edge.label && sizeOf(wrapLinkText(edge.label, width)) })),
})

/** Stacks the parts, with link text as wide as the lanes beside them allow. */
function stacked(
  authored: View,
  ranked: Part[],
  width: number,
  solves: number,
  place: (view: MeasuredView, ranked: Part[], width: number) => TracedGeometry,
): Geometry {
  const widths = width < 500 ? narrowText : [wideText, ...narrowText]
  let failure
  for (const [i, room] of widths.entries()) {
    const view = worded(authored, room)
    if (i && !tallest(view.edges)) break
    try {
      const geometry = place(view, ranked, width)
      orient(view, geometry, false)
      return finish(view, geometry, solves)
    } catch (error) {
      if (!(error instanceof LayoutError)) throw error
      failure ??= error
    }
  }
  throw failure
}

// Prepared drawings record at most this many placement attempts.
const maxSolves = 5

/** What a rejected left-to-right attempt measured, for the author to act on. */
function sidewaysAttempt(view: MeasuredView, geometry: Geometry, plan: Plan, gap: number): Attempt {
  const nodes = new Map(view.nodes.map((n) => [n.id, n]))
  const widthOf = (node: Part, group?: Group) => preferred(node, group, nodes, plan)
  return {
    width: geometry.width,
    parts: geometry.boxes.map(({ id, x, w }) => {
      const node = nodes.get(id)!
      const group = groupOf(view, id)
      const nameless = { ...node, label: '', subtitle: '' }
      return { id, x, w, natural: widthOf(node, group), least: widthOf(nameless, group) }
    }),
    gap,
    // Labels only take room when the gap is no wider than they need.
    unlabeledGap: gap > leastGap(view, plan) ? gap : leastGap({ ...view, edges: [] }, plan),
  }
}

/** What a series of plans led to. */
interface Outcome {
  /** The first drawing that fits. */
  drawn?: Geometry
  across?: boolean
  solves: number
  /** The narrowest drawing that doesn't fit. */
  overflow?: Geometry
  /** Why the last plan that failed did. */
  failure?: LayoutError
  /** The narrowest left-to-right drawing that doesn't fit. */
  sideways?: Attempt
}

/** Tries plans until a drawing fits, and keeps what the others found. */
async function attempt(
  view: MeasuredView,
  width: number,
  rows: Part[][] | null,
  plans: Plan[],
  place: Placer,
): Promise<Outcome> {
  // The cache lives for one view, so role, content, inventory and metric revision are constant.
  const cache = new Map<string, Content>()
  let solves = 0
  let overflow: Geometry | undefined
  let failure: LayoutError | undefined
  let sideways: Attempt | undefined
  const isFirstEnough = isTooSlowToCompare(view)
  for (const plan of plans) {
    if (solves === maxSolves || (overflow && isFirstEnough)) break
    try {
      const { boxes, policy } = shape(view, width, rows, plan, cache)
      const ordered = { ...view, edges: arrangeEdges(view, plan) }
      solves++
      const graph = await solve(ordered, boxes, { ...policy, ...plan, phone: width < 500 }, place)
      const geometry: TracedGeometry = project(ordered, boxes, graph, width, plan.places, undefined, undefined)
      const links = new Map(geometry.routes.map((r) => [r.key, r] as const))
      geometry.routes = view.edges.map((e) => links.get(e.id)!)
      orient(view, geometry, policy.across)
      const result = finish(view, geometry, solves)
      if (result.width <= width) return { drawn: result, across: !!plan.across, solves, sideways }
      if (plan.across && (!sideways || sideways.width > result.width))
        sideways = sidewaysAttempt(view, result, plan, policy.gap)
      if (!plan.mustFit && (!overflow || result.width < overflow.width)) overflow = result
    } catch (error) {
      if (!(error instanceof LayoutError)) throw error
      failure = error
    }
  }
  return { solves, overflow, failure, sideways }
}

/** The narrower of two drawings that didn't fit, where either can be missing. */
const narrower = (a?: Geometry, b?: Geometry) => (a && (!b || b.width >= a.width) ? a : b)

/**
 * Lay out all visible faces and directional connections in CSS pixel space. Beside the geometry, say
 * whether it reads across, and what the narrowest rejected left-to-right attempt measured.
 * @param place - Runs the engine on one graph.
 * @throws {LayoutError} When input is outside the working range or cannot fit safely.
 */
export async function layout(graph: View, width: number, place: Placer): Promise<Arrangement> {
  const large = isLarge(graph)
  const authored = withinReach(graph)
  const view = worded(authored, width < 500 ? narrowText[0] : wideText)
  const rows = ranks(view)
  const ranked = rows?.flat() ?? view.nodes
  const dense = large || (!view.story && !view.path?.includes('.') && view.nodes.length >= 18)
  const quickOnly = large || (dense && hasWideLabeledFan(view))
  const tree = usesGroupTree(view)
  // Small trees stack directly on a phone. Large ones may need a scrolling drawing if the stack fails.
  const choices = tree && width < 500 && !quickOnly ? [] : plans(view, rows, width, dense, quickOnly)
  const first = await attempt(view, width, rows, choices, place)
  const { sideways } = first
  let { solves, overflow, failure } = first
  const laidOut = (geometry: Geometry, across: boolean): Arrangement => ({ geometry, across, dense, sideways })
  if (first.drawn) return laidOut(first.drawn, !!first.across)
  if (overflow && dense && !tree) return laidOut({ ...overflow, solves }, false)
  if (dense && !quickOnly && !tree && view.groups.length) {
    const [bounded, narrow] = roomier(view)
    const tries = width < 500 ? [narrow] : tooLong(view, width) ? [bounded] : [bounded, narrow]
    const second = await attempt(view, width, rows, tries, place)
    solves = Math.min(maxSolves, solves + second.solves)
    if (second.drawn) return laidOut({ ...second.drawn, solves }, false)
    overflow = second.overflow
  }
  try {
    return laidOut(stacked(authored, ranked, width, solves, tree || dense ? column : stack), false)
  } catch (error) {
    if (!(error instanceof LayoutError)) throw error
    // Rather than refuse a small graph, or draw it several pages wide, give it the room a large one has.
    if (!quickOnly && !view.story && (overflow || width >= 800)) {
      const last = await attempt(view, width, rows, plans(view, rows, width, true, true), place)
      const geometry = last.drawn ?? narrower(overflow, last.overflow)
      if (geometry) return laidOut({ ...geometry, solves: Math.min(maxSolves, solves + last.solves) }, false)
    }
    if (overflow) return laidOut({ ...overflow, solves }, false)
    throw failure?.cause || (failure && (tree || dense)) ? failure : error
  }
}
