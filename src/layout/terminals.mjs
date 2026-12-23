/** Fit directional endpoints to the painted outline rather than the layout rectangle. */
import { labelBranches } from './decisions.mjs'
import { verify } from './clearance.js'
import { LayoutError } from './error.js'
import { inset, onOutline } from '../outline.js'

function distances(points) {
  const cumulative = [0]
  for (const [i, point] of points.slice(1).entries()) {
    const from = points[i]
    cumulative.push(cumulative[i] + Math.hypot(point.x - from.x, point.y - from.y))
  }
  return cumulative
}

function attachEnd(point, next, box, shape) {
  const horizontal = point.y === next.y
  const axis = horizontal ? 'x' : 'y'
  const far = point[axis] > box[axis]
  const along = horizontal ? point.y - box.y : point.x - box.x
  const distance = inset(shape, box, horizontal, far, along)
  point[axis] += far ? -distance : distance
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

/** What a link can end on, and how it's outlined. A group is a plain rectangle there. */
function endsIn(view, geometry) {
  const outlines = geometry.groups.map((group) => [group.id, { ...group, rows: [] }])
  return {
    boxes: new Map([...outlines, ...geometry.boxes.map((box) => [box.id, box])]),
    shapes: new Map([...outlines.map(([id]) => [id, 'square']), ...view.nodes.map(({ id, shape }) => [id, shape])]),
  }
}

/** A step in a link this small reads as a mistake. */
const kink = 8
/** The least space between two links on one side of a part, and from a link to the end of that side. */
const portGap = 12

/**
 * Moves an end along its side so that the link meets it without a small step just before.
 *
 * @param points - The link's points, from the end to move. It loses the step when there is room to.
 * @param others - Where the other links meet the same part.
 */
function straighten(points, box, shape, others) {
  const [end, corner, step, next] = points
  if (!next || box.rows.length) return
  const [along, side] = end.x === corner.x ? ['x', 'w'] : ['y', 'h']
  if (corner[along] === step[along] || step[along] !== next[along]) return
  const at = { ...end, [along]: step[along] }
  const inside = at[along] - box[along]
  const across = along === 'x' ? 'y' : 'x'
  if (
    Math.abs(step[along] - end[along]) > kink ||
    Math.min(inside, box[side] - inside) < portGap ||
    others.some((other) => other[across] === at[across] && Math.abs(other[along] - at[along]) < portGap) ||
    !onOutline(shape === 'diamond' ? 'square' : shape, box, at)
  )
    return
  points.splice(0, 3, at)
}

/** Takes small steps out of the links that have room for it. */
function straightened(view, geometry) {
  const { boxes, shapes } = endsIn(view, geometry)
  const routes = geometry.routes.map((route) => ({ ...route, points: [...route.points] }))
  for (const [i, { points }] of routes.entries()) {
    const { from, to } = view.edges[i]
    const ends = routes.flatMap((route) => (route.points === points ? [] : [route.points[0], route.points.at(-1)]))
    straighten(points, boxes.get(from), shapes.get(from), ends)
    points.reverse()
    straighten(points, boxes.get(to), shapes.get(to), ends)
    points.reverse()
  }
  return { ...geometry, routes }
}

/** Prepare one independent, serializable result per layout. */
export function finish(view, geometry, solves) {
  for (const route of geometry.routes) route.points = simplify(route.points)
  const straight = straightened(view, structuredClone(geometry))
  if (straight.routes.every(({ points }, i) => points.length === geometry.routes[i].points.length))
    return attach(view, geometry, solves)
  try {
    return attach(view, straight, solves)
  } catch (error) {
    if (!(error instanceof LayoutError)) throw error
    return attach(view, geometry, solves)
  }
}

function attach(view, geometry, solves) {
  const { boxes, shapes } = endsIn(view, geometry)
  const decisions = new Set(view.nodes.filter((n) => n.shape === 'diamond').map((n) => n.id))
  for (const [i, route] of geometry.routes.entries()) {
    const { from, to } = view.edges[i]
    const { points } = route
    attachEnd(points[0], points[1], boxes.get(from), shapes.get(from))
    attachEnd(points.at(-1), points.at(-2), boxes.get(to), shapes.get(to))
    route.distances = distances(route.points)
  }
  if (decisions.size) labelBranches(geometry, view, decisions)
  verify(view, geometry)
  return { ...geometry, solves }
}
