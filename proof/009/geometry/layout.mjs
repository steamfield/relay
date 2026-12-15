/** Fit an authored view into a measured article slot without scaling its type. */
import { SourceError } from '../contract.mjs'
import { labelWidth } from '../../poc/measure.mjs'
import { measure, naturalWidth, textWidth } from './measure.mjs'
import { solve } from './engine.mjs'
import { project } from './project.mjs'
import { finish } from './terminals.mjs'
import { stack } from './stack.mjs'

function ranks(view) {
  const remaining = new Set(view.nodes.map((n) => n.id))
  const layers = []
  while (remaining.size) {
    const blocked = new Set(view.edges.filter((e) => remaining.has(e.from)).map((e) => e.to))
    const row = view.nodes.filter((n) => remaining.has(n.id) && !blocked.has(n.id))
    if (!row.length) return null
    layers.push(row)
    for (const { id } of row) remaining.delete(id)
  }
  return layers
}

function shape(view, slot, rows, { compact, across, cap = Infinity }) {
  const nodes = new Map(view.nodes.map((n) => [n.id, n]))
  const byRow = across && rows
  const layer = new Map()
  let expected = 20
  const boxes = (byRow || view.nodes.map((n) => [n])).flatMap((row, r) => {
    const widths = row.map((n) => {
      const group = view.groups.find((group) => group.nodes.includes(n.id))
      // Allow the heading to occupy a clear interval between adjacent entering ports.
      const heading = group ? textWidth(group.label) + 4 : 0
      return Math.max(heading, naturalWidth(n, nodes, compact))
    })
    const uniform = Math.max(...widths)
    const limit = Math.max(
      cap,
      ...row.map((n) =>
        n.shape === 'diamond'
          ? naturalWidth(n, nodes, compact)
          : n.rows.length
            ? 226
            : n.status
              ? 124
              : n.inside
                ? 116
                : 96,
      ),
    )
    const width = Math.min(uniform, limit)
    expected += width
    const measured = row.map((n) => {
      layer.set(n.id, r)
      return measure(n, nodes, width)
    })
    // Keep a full half-pitch clear above the first port and below the last.
    const portHeight =
      byRow && !view.groups.length
        ? Math.max(
            ...row.map(
              (node) =>
                16 *
                Math.max(
                  view.edges.filter((e) => e.from === node.id).length,
                  view.edges.filter((e) => e.to === node.id).length,
                ),
            ),
          )
        : 0
    const h = Math.max(portHeight, ...measured.map((b) => b.h))
    for (const b of measured) {
      if (!view.story && !b.subtitle.length && !row.find((n) => n.id === b.id).inside)
        b.titleY += (h - b.h) / 2
      b.h = h
    }
    return measured
  })
  const fixed = !!byRow && !view.groups.length
  const ordered = !!byRow
  const minGap = Math.max(
    compact ? 56 : 76,
    ...view.edges.map((e) => (e.label ? labelWidth(e.label) + 44 : 0)),
  )
  const perGap = byRow ? Math.floor((slot - expected) / Math.max(1, rows.length - 1)) : 140
  const gap = across ? Math.max(minGap, Math.min(view.groups.length ? 260 : 144, perGap)) : compact ? 44 : 54
  return { boxes, policy: { fixed, layer, ordered, across, gap, compact } }
}

function plans(view, rows, width, dense) {
  const across = ['LR', 'RL'].includes(view.direction) && width >= 500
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
  if (
    width < 500 &&
    rows &&
    (view.groups.length ||
      view.nodes.some((n) => n.rows.length || n.shape === 'diamond') ||
      (rows.some((row) => row.length > 2) && !view.nodes.some((n) => n.inside)))
  )
    return []
  if (across) return [{ across }, { across, compact: true, cap: 164 }, { compact: true }]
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

function orient(view, geometry) {
  const horizontal = view.direction === 'RL' && geometry.width >= 500
  if (!horizontal && view.direction !== 'BT') return
  const axis = horizontal ? 'x' : 'y'
  const span = horizontal ? 'w' : 'h'
  const size = horizontal ? geometry.width : geometry.height
  for (const b of [...geometry.boxes, ...geometry.groups]) b[axis] = size - b[axis] - b[span]
  for (const g of geometry.groups) {
    if (horizontal) g.headingX = size - g.headingX - g.headingWidth
    else g.headingY = g.y + g.h - 12
  }
  for (const r of geometry.routes) {
    for (const point of r.points) point[axis] = size - point[axis]
    if (r.label) r.label[axis] = size - r.label[axis] + (horizontal ? 0 : 8)
  }
}

/**
 * Lay out all visible faces and directional connections in CSS pixel space.
 * @throws {SourceError} When input is outside the working range or cannot fit safely.
 */
export async function layout(view, width) {
  if (!Number.isInteger(width) || width < 288 || width > 1120) {
    throw new SourceError(
      'The preview width is outside the supported range.',
      'Use a whole number from 288 to 1120 pixels.',
    )
  }
  const rows = ranks(view)
  const dense = !view.story && !view.path?.includes('.') && view.nodes.length >= 18
  let solves = 0,
    overflow,
    failure
  for (const plan of plans(view, rows, width, dense)) {
    const { boxes, policy } = shape(view, width, rows, plan)
    const ordered = { ...view, edges: arrangeEdges(view, plan) }
    solves++
    const graph = await solve(ordered, boxes, { ...policy, ...plan })
    if (graph.width > width && !dense) continue
    try {
      const geometry = project(ordered, boxes, graph, width)
      const links = new Map(geometry.routes.map((r) => [r.key, r]))
      geometry.routes = view.edges.map((e) => links.get(e.from + '>' + e.to))
      orient(view, geometry)
      if (geometry.width <= width) return finish(view, geometry, solves)
      if (!overflow || geometry.width < overflow.width) overflow = geometry
    } catch (error) {
      if (!(error instanceof SourceError)) throw error
      failure = error
    }
  }
  if (overflow) return finish(view, overflow, solves)
  if (failure && (!rows || dense)) throw failure
  const geometry = stack(view, rows?.flat() ?? view.nodes, width)
  orient(view, geometry)
  return finish(view, geometry, solves)
}
