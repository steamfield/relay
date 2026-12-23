/** Fit an authored view into a measured article slot without scaling its type. */
import { circular } from '../outline.js'
import { LayoutError } from './error.js'
import { sheetsOf, sizeOf, wordWidth, wrapLinkText } from './type.mjs'
import { measure, naturalWidth, textWidth } from './measure.mjs'
import { portRoom, spreadWidth } from './ports.mjs'
import { solve } from './engine.mjs'
import { project } from './project.mjs'
import { finish } from './terminals.mjs'
import { stack } from './stack.mjs'
import { tallest } from './trim.mjs'

function ranks(view) {
  const remaining = new Set(view.nodes.map((n) => n.id))
  const layers = []
  const links = view.edges.filter((e) => e.from !== e.to)
  while (remaining.size) {
    const blocked = new Set(links.filter((e) => remaining.has(e.from)).map((e) => e.to))
    const row = view.nodes.filter((n) => remaining.has(n.id) && !blocked.has(n.id))
    if (!row.length) return null
    layers.push(row)
    for (const { id } of row) remaining.delete(id)
  }
  return layers
}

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

function shape(view, slot, rows, { compact, across, tight, snug, split = compact && !tight, cap = Infinity }, cache) {
  const nodes = new Map(view.nodes.map((n) => [n.id, n]))
  const byRow = across && rows
  const fixed = !!byRow && !view.groups.length
  const layer = new Map()
  let expected = 20
  const boxes = (byRow || view.nodes.map((n) => [n])).flatMap((row, r) => {
    const widths = row.map((n) => {
      return Math.max(headingWidth(groupOf(view, n.id), snug), naturalWidth(n, nodes, compact, tight, snug, split))
    })
    const uniform = Math.max(...widths)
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
    const fitted = Math.min(uniform, words <= room ? Math.max(limit, words) : limit)
    const width = Math.max(fitted, ...row.map((n) => spreadWidth(n, view.edges, across)))
    if (tight && !split && words > width)
      throw new LayoutError('A narrow column would split a word.', 'Widen the diagram or shorten the name.')
    expected += width
    const measured = row.map((n) => {
      layer.set(n.id, r)
      const key = n.id + ':' + width + (snug ? ':snug' : '')
      if (!cache.has(key)) cache.set(key, measure(n, nodes, width, snug))
      return { ...cache.get(key) }
    })
    const h = Math.max(...measured.map((b) => Math.max(b.h, portRoom(nodes.get(b.id), view.edges, fixed, across))))
    for (const b of measured) {
      const node = nodes.get(b.id)
      if (circular(node.shape) || node.shape === 'pill') {
        const height = Math.max(b.h, portRoom(node, view.edges, fixed, across))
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

function plans(view, rows, width, dense) {
  if (dense) {
    const wide = { layered: true, compact: true, bound: 4, reverse: true }
    const medium = { layered: true, compact: true, bound: 1, weighted: true }
    return [
      ...(width >= 800 ? [wide, { ...wide, reverse: false }] : []),
      medium,
      { ...medium, weighted: false },
      { ...wide, reserve: true },
    ]
  }
  // Without messages to place, a phone can keep the authored direction or put branches side by side.
  if (width < 500 && !view.story) {
    const sideways = { across: true, compact: true, tight: true, cap: 110 }
    const down = { compact: true, tight: true, cap: Math.floor((width - 42) / 2) }
    return [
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
    return [{ across: true }, { across: true, compact: true, cap: 164 }, { compact: true }]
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
function stacked(authored, ranked, width, solves) {
  const widths = width < 500 ? narrowText : [wideText, ...narrowText]
  let failure
  for (const [i, room] of widths.entries()) {
    const view = worded(authored, room)
    if (i && !tallest(view.edges)) break
    try {
      const geometry = stack(view, ranked, width)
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
  const widthOf = (node, group) =>
    Math.max(headingWidth(group, plan.snug), naturalWidth(node, nodes, plan.compact, plan.tight, plan.snug, plan.split))
  return {
    width: geometry.width,
    parts: geometry.boxes.map(({ id, x, w }) => {
      const node = nodes.get(id)
      const group = groupOf(view, id)
      const nameless = { ...node, label: '', subtitle: '' }
      return { id, x, w, natural: widthOf(node, group), least: widthOf(nameless, group) }
    }),
    gap,
    unlabeledGap: leastGap({ ...view, edges: [] }, plan),
  }
}

/**
 * Lay out all visible faces and directional connections in CSS pixel space. Beside the geometry, say
 * whether it reads across, and what the narrowest rejected left-to-right attempt measured.
 * @throws {LayoutError} When input is outside the working range or cannot fit safely.
 */
export async function layout(authored, width) {
  const view = worded(authored, width < 500 ? narrowText[0] : wideText)
  // The cache lives for one view, so role, content, inventory and metric revision are constant.
  const cache = new Map()
  const rows = ranks(view)
  const dense = !view.story && !view.path?.includes('.') && view.nodes.length >= 18
  let solves = 0,
    overflow,
    failure,
    sideways
  const laidOut = (geometry, across) => ({ geometry, across, dense, sideways })
  for (const plan of plans(view, rows, width, dense)) {
    if (solves === maxSolves) break
    try {
      const { boxes, policy } = shape(view, width, rows, plan, cache)
      const ordered = { ...view, edges: arrangeEdges(view, plan) }
      solves++
      const graph = await solve(ordered, boxes, { ...policy, ...plan })
      const geometry = project(ordered, boxes, graph, width)
      const links = new Map(geometry.routes.map((r) => [r.key, r]))
      geometry.routes = view.edges.map((e) => links.get(e.id))
      orient(view, geometry, policy.across)
      const result = finish(view, geometry, solves)
      if (result.width <= width) return laidOut(result, !!plan.across)
      if (plan.across && !(sideways?.width <= result.width)) 
        sideways = sidewaysAttempt(view, result, plan, policy.gap)
      if (!overflow || result.width < overflow.width) overflow = result
    } catch (error) {
      if (!(error instanceof LayoutError)) throw error
      failure = error
    }
  }
  if (overflow && dense) return laidOut({ ...overflow, solves }, false)
  if (failure && dense) throw failure
  try {
    return laidOut(stacked(authored, rows?.flat() ?? view.nodes, width, solves), false)
  } catch (error) {
    if (!(error instanceof LayoutError)) throw error
    if (overflow) return laidOut({ ...overflow, solves }, false)
    throw failure?.cause ? failure : error
  }
}
