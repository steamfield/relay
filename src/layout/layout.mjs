/** Fit an authored view into a measured article slot without scaling its type. */
import { shortLabel } from '../payload/limits.js'
import { circular } from '../outline.js'
import { LayoutError } from './error.js'
import { sheetsOf, sizeOf, wordWidth, wrapLinkText } from './type.mjs'
import { measure, naturalWidth, textWidth } from './measure.mjs'
import { portRoom, spreadWidth } from './ports.mjs'
import { solve } from './engine.mjs'
import { project } from './project.mjs'
import { finish } from './terminals.mjs'
import { stack } from './stack.mjs'
import { column } from './column.js'
import { ownGroupLinks, usesGroupTree } from './nesting.js'
import { readsAcross } from './tree.js'
import { ranks } from './ranks.js'
import { hasWideLabeledFan, isLarge, isSlow, isStretched, isTooSlowToCompare, rankBound, withinReach } from './size.js'
import { tallest } from './trim.mjs'

/** The smallest space between columns that every link label fits in. */
function leastGap(view, { compact, tight }) {
  return Math.max(
    tight ? 36 : compact ? 56 : 76,
    ...view.edges.map((e) => (e.text ? e.text.w + 44 : 0)),
  )
}

/** Choose the space between ranks from what has to be drawn in it. */
function rankGap(view, rows, room, { compact, across, tight }) {
  if (!across) return tight ? 34 : compact || !view.story ? 44 : 54
  const least = leastGap(view, { compact, tight })
  if (tight) return least
  // Stories need room for messages between ranks. Plain drawings read better with their boxes close.
  const widest = view.story ? (view.groups.length ? 260 : 144) : view.groups.length ? 140 : 88
  return Math.max(least, Math.min(widest, rows ? Math.floor(room / Math.max(1, rows.length - 1)) : 140))
}

const groupOf = (view, id) => view.groups.find((group) => group.nodes.includes(id))

/** Allow the heading to occupy a clear interval between adjacent entering ports. */
const headingWidth = (group, snug) => (group ? textWidth(group.label) + (snug ? 2 : 4) : 0)

/** The width a part would like. A group's title sits above its parts, so they are as wide as it, except circles. */
function preferred(node, group, nodes, { compact, tight, snug, split }) {
  const own = naturalWidth(node, nodes, compact, tight, snug, split)
  return circular(node.shape) ? own : Math.max(headingWidth(group, snug), own)
}

function shape(view, slot, rows, { compact, across, tight, snug, split = compact && !tight, cap = Infinity }, cache) {
  const nodes = new Map(view.nodes.map((n) => [n.id, n]))
  const tree = usesGroupTree(view)
  const own = ownGroupLinks(view)
  // A link between a group and its own part takes no place among the others at that part.
  const links = view.edges.filter((edge) => !own.has(edge.id))
  const acrossAt = tree ? readsAcross(view, across) : () => across
  // In a tree the group itself is as wide as its title.
  const titled = (id) => (tree ? undefined : groupOf(view, id))
  const byRow = across && rows
  const fixed = !!byRow && !view.groups.length
  const layer = new Map()
  let expected = 20
  const boxes = (byRow || view.nodes.map((n) => [n])).flatMap((row, r) => {
    const natural = (n) => {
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
    const peers = rows?.find((peer) => peer.includes(row[0])).length ?? 1
    const room = Math.floor((slot - 42 * (peers - 1)) / peers)
    const words = Math.max(...row.map((n) => (n.shape === 'diamond' ? 0 : wordWidth(n, snug))))
    const widest = words <= room ? Math.max(limit, words) : limit
    const spread = (n) => spreadWidth(n, links, acrossAt(n.id))
    const plate = Math.max(Math.min(uniform, widest), ...plates.map(spread))
    const widthOf = (n) => (circular(n.shape) ? Math.max(Math.min(natural(n), widest), spread(n)) : plate)
    const width = Math.max(...row.map(widthOf))
    if (tight && !split && words > width)
      throw new LayoutError('A narrow column would split a word.', 'Widen the diagram or shorten the name.')
    expected += width
    const measured = row.map((n) => {
      layer.set(n.id, r)
      const own = widthOf(n)
      const key = n.id + ':' + own + (snug ? ':snug' : '')
      if (!cache.has(key)) cache.set(key, measure(n, nodes, own, snug))
      return { ...cache.get(key) }
    })
    const heightOf = (b) => Math.max(b.h, portRoom(nodes.get(b.id), links, fixed, acrossAt(b.id)))
    const h = Math.max(...measured.filter((b) => !circular(nodes.get(b.id).shape)).map(heightOf))
    for (const b of measured) {
      const node = nodes.get(b.id)
      if (circular(node.shape) || node.shape === 'pill') {
        const height = heightOf(b)
        const shift = (height - b.h) / 2
        b.w = Math.max(b.w, height)
        b.h = height
        b.titleY += shift
        b.detailY += shift
        if (b.ownerLines) b.ownerY += shift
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

/** Where along an upright link its text can go in a large graph, the middle first. */
const manyPlaces = [1 / 2, ...Array.from({ length: 19 }, (_, i) => (i + 1) / 20)]

/**
 * A large graph can't try many arrangements, so each one leaves room for whole lines of text and for the
 * ends of links in groups.
 */
const crowded = { roomy: true, textRoom: true, places: manyPlaces }

/** Tells whether to skip the slowest plans. A phone draws longer links as ordinary ones. */
const tooLong = (view, width) => width >= 500 && isStretched(view)

function plans(view, rows, width, dense, large) {
  if (dense) {
    const bound = rankBound(view)
    const quick = isSlow(view, bound)
    const wide = { layered: true, compact: true, bound, quick, reverse: true, ...(large && crowded) }
    // One part in a rank would take seconds. Then a phone gets the same choices as a wide page.
    const isTooSlow = !large && isSlow(view, 1)
    const choices = width >= 800 || isTooSlow ? [wide, { ...wide, reverse: false }] : []
    const isDone = large || tooLong(view, width)
    if (!isDone && isTooSlow) {
      choices.push({ ...wide, quick: true })
      // Several pages long, so it's only better than a drawing that scrolls sideways when it fits.
      if (width >= 800) choices.push({ ...wide, bound: 1, quick: true, mustFit: true })
    } else if (!isDone) {
      const medium = { layered: true, compact: true, bound: 1 }
      // Putting the heavy links first changes nothing when all are alike.
      if (view.edges.some(({ heavy }) => heavy)) choices.push({ ...medium, weighted: true })
      choices.push(medium)
    }
    // Only a group has a heading to reserve space for.
    if (view.groups.length) choices.push({ ...wide, reserve: true })
    return choices.length ? choices : [wide]
  }
  // Without messages to place, a phone can keep the authored direction or put branches side by side.
  if (width < 500 && !view.story) {
    const long = view.nodes.some(({ label }) => [...label].length > shortLabel)
    const sideways = { across: true, compact: true, tight: true, cap: 110 }
    const down = { compact: true, tight: true, cap: Math.floor((width - 42) / 2) }
    return [
      ...(long ? [{ compact: true, cap: width - 24 }] : []),
      ...(['LR', 'RL'].includes(view.direction) ? [sideways, { ...sideways, snug: true }] : []),
      down,
      { ...down, cap: 100 },
      { ...down, layered: true, bound: 2 },
      // Splitting a word is better than giving up the branches or overflowing.
      { ...down, layered: true, bound: 2, split: true },
      ...roomy(view, rows, width),
    ]
  }
  return roomy(view, rows, width)
}

/** Plans that leave room for story messages between the parts. */
function roomy(view, rows, width) {
  if (
    width < 500 &&
    rows &&
    (view.groups.length ||
      view.nodes.some((n) => n.rows.length || n.shape === 'diamond') ||
      (rows.some((row) => row.length > 2) && !view.nodes.some((n) => n.inside)))
  )
    return []
  if (['LR', 'RL'].includes(view.direction) && width >= 500)
    return [
      { across: true },
      { across: true, compact: true, cap: 164 },
      // Before the drawing has to turn, give the links in its groups the room an arrow needs.
      ...(view.groups.length ? [{ across: true, compact: true, cap: 164, roomy: true }] : []),
      { compact: true },
    ]
  if (width < 500 && rows?.some((r) => r.length > 1)) {
    const cap = Math.floor((width - 42) / 2)
    return [
      { compact: true, cap },
      { compact: true, cap: Math.max(116, cap - 7), layered: true, bound: 1 },
    ]
  }
  return [{}, { compact: true }, { compact: true, layered: true, bound: 2 }]
}

function arrangeEdges(view, plan) {
  if (plan.reverse) return view.edges.toReversed()
  if (plan.weighted) return view.edges.toSorted((a, b) => Number(b.heavy) - Number(a.heavy))
  return view.edges
}

function orient(view, geometry, across) {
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
    if (r.label) r.label[axis] = size - r.label[axis] + (horizontal ? 0 : 8 - view.edges[i].text.rise)
  }
}

/** How wide a line of link text can be in the wide drawing. */
const wideText = 140
/** What a phone has beside its parts, from the most readable to the least. */
const narrowText = [120, 108, 96]

/** Gives every link its text, wrapped to a width. */
const worded = (view, width) => ({
  ...view,
  edges: view.edges.map((edge) => ({ ...edge, text: edge.label && sizeOf(wrapLinkText(edge.label, width)) })),
})

/** Stacks the parts, with link text as wide as the lanes beside them allow. */
function stacked(authored, ranked, width, solves, place = stack) {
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
function sidewaysAttempt(view, geometry, plan, gap) {
  const nodes = new Map(view.nodes.map((n) => [n.id, n]))
  const widthOf = (node, group) => preferred(node, group, nodes, plan)
  return {
    width: geometry.width,
    parts: geometry.boxes.map(({ id, x, w }) => {
      const node = nodes.get(id)
      const group = groupOf(view, id)
      const nameless = { ...node, label: '', subtitle: '' }
      return { id, x, w, natural: widthOf(node, group), least: widthOf(nameless, group) }
    }),
    gap,
    // Labels only take room when the gap is no wider than they need.
    unlabeledGap: gap > leastGap(view, plan) ? gap : leastGap({ ...view, edges: [] }, plan),
  }
}

/** Tries plans until a drawing fits, and keeps what the others found. */
async function attempt(view, width, rows, plans, place) {
  // The cache lives for one view, so role, content, inventory and metric revision are constant.
  const cache = new Map()
  let solves = 0,
    overflow,
    failure,
    sideways
  const isFirstEnough = isTooSlowToCompare(view)
  for (const plan of plans) {
    if (solves === maxSolves || (overflow && isFirstEnough)) break
    try {
      const { boxes, policy } = shape(view, width, rows, plan, cache)
      const ordered = { ...view, edges: arrangeEdges(view, plan) }
      solves++
      const graph = await solve(ordered, boxes, { ...policy, ...plan, phone: width < 500 }, place)
      const geometry = project(ordered, boxes, graph, width, plan.places)
      const links = new Map(geometry.routes.map((r) => [r.key, r]))
      geometry.routes = view.edges.map((e) => links.get(e.id))
      orient(view, geometry, policy.across)
      const result = finish(view, geometry, solves)
      if (result.width <= width) return { drawn: result, across: !!plan.across, solves, sideways }
      if (plan.across && !(sideways?.width <= result.width))
        sideways = sidewaysAttempt(view, result, plan, policy.gap)
      if (!plan.mustFit && (!overflow || result.width < overflow.width)) overflow = result
    } catch (error) {
      if (!(error instanceof LayoutError)) throw error
      failure = error
    }
  }
  return { solves, overflow, failure, sideways }
}

/** Plans for a crowded graph whose groups left no room for the ends of its links. */
const roomier = (view) => [
  { layered: true, compact: true, bound: 4, roomy: true },
  isSlow(view, 1)
    ? { layered: true, compact: true, bound: 4, quick: true, roomy: true }
    : { layered: true, compact: true, bound: 1, weighted: true, roomy: true },
]

/** The narrower of two drawings that didn't fit, where either can be missing. */
const narrower = (a, b) => (a && !(b?.width < a.width) ? a : b)

/**
 * Lay out all visible faces and directional connections in CSS pixel space. Beside the geometry, say
 * whether it reads across, and what the narrowest rejected left-to-right attempt measured.
 * @param place - Runs the engine on one graph.
 * @throws {LayoutError} When input is outside the working range or cannot fit safely.
 */
export async function layout(graph, width, place) {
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
  const laidOut = (geometry, across) => ({ geometry, across, dense, sideways })
  if (first.drawn) return laidOut(first.drawn, first.across)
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
