/** Fit directional endpoints to the painted outline rather than the layout rectangle. */
import { labelBranches } from './decisions.mjs'
import { verify } from './clearance.js'

function distances(points) {
  const cumulative = [0]
  for (const [i, point] of points.slice(1).entries()) {
    const from = points[i]
    cumulative.push(cumulative[i] + Math.hypot(point.x - from.x, point.y - from.y))
  }
  return cumulative
}

function diamond(point, box) {
  const { x, y, w, h } = box
  if (point.x === x || point.x === x + w) {
    const inset = (Math.abs(point.y - y - h / 2) * w) / h
    point.x += point.x === x ? inset : -inset
  } else {
    const inset = (Math.abs(point.x - x - w / 2) * h) / w
    point.y += point.y === y ? inset : -inset
  }
}

/** Remove redundant hierarchy bends before sampling the SVG's rounded corners. */
function simplify(points) {
  const out = []
  for (const point of points) {
    const a = out.at(-2),
      b = out.at(-1)
    if (b && point.x === b.x && point.y === b.y) continue
    if (a && ((a.x === b.x && b.x === point.x) || (a.y === b.y && b.y === point.y))) out.pop()
    out.push(point)
  }
  return out
}

/** Prepare one independent, serializable result per layout. */
export function finish(view, geometry, solves) {
  const decisions = new Map(
    view.nodes.filter((n) => n.shape === 'diamond').map((n) => [n.id, geometry.boxes.find((b) => b.id === n.id)]),
  )
  for (const [i, route] of geometry.routes.entries()) {
    const { from, to } = view.edges[i]
    route.points = simplify(route.points)
    if (decisions.has(from)) diamond(route.points[0], decisions.get(from))
    if (decisions.has(to)) diamond(route.points.at(-1), decisions.get(to))
    route.distances = distances(route.points)
  }
  if (decisions.size) labelBranches(geometry, view, decisions)
  verify(view, geometry)
  return { ...geometry, solves }
}
