/** Find clear label positions on ELK routes. */
import { LayoutError } from './error.js'
import { textArea } from './type.mjs'

function intersects(a, b, clearance) {
  return (
    a.x < b.x + b.w + clearance &&
    a.x + a.w + clearance > b.x &&
    a.y < b.y + b.h + clearance &&
    a.y + a.h + clearance > b.y
  )
}

function segmentsOf({ points, key }) {
  return points.slice(1).map((p, i) => {
    const q = points[i]
    return { key, x: Math.min(p.x, q.x), y: Math.min(p.y, q.y), w: Math.abs(p.x - q.x), h: Math.abs(p.y - q.y) }
  })
}

/** Where along an upright link its text can go. Links around groups in groups are long and have more places. */
export const morePlaces = [1 / 2, 1 / 4, 3 / 4, 1 / 8, 3 / 8, 5 / 8, 7 / 8]

function anchors(segment, { w: width, rise }, loop, labelRight, places) {
  const { x, y, w, h } = segment
  if (w >= width + 24) {
    const end = width / 2 + 12
    const positions = [x + w / 2, x + w - end, x + end]
    return positions.flatMap((x) => [
      { x, y: y - 10 - rise },
      { x, y: y + 20 },
    ])
  }
  if (h >= (loop ? 12 : 36)) {
    const gap = (labelRight ? 1 : -1) * (width / 2 + 10)
    // Text of several lines has fewer clear places, so it can go nearer to either end too.
    const shares = places ?? (rise ? [1 / 2, 1 / 4, 3 / 4] : [1 / 2])
    return shares.flatMap((share) => {
      const baseline = y + h * share + 4 - rise / 2
      return [
        { x: x + gap, y: baseline },
        { x: x - gap, y: baseline },
      ]
    })
  }
  return []
}

function placeLabel(route, edge, obstacles, width, height, labelRight, places, avoid = []) {
  const segments = segmentsOf(route).sort((a, b) => b.w - a.w || b.h - a.h)
  for (const segment of segments) {
    for (const label of anchors(segment, edge.text, edge.from === edge.to, labelRight, places)) {
      const area = textArea(label, edge.text)
      if (area.x < 5 || area.y < 5 || area.x + area.w > width - 5 || area.y + area.h > height - 5) continue
      if (obstacles.some((o) => intersects(area, o, 5))) continue
      if (avoid.some((line) => intersects(area, line, 2))) continue
      obstacles.push(area)
      return edge.text.rise ? { ...label, lines: edge.text.lines } : label
    }
  }
  // A crowded drawing may have room only on the outline of a group.
  if (avoid.length) return placeLabel(route, edge, obstacles, width, height, labelRight, places)
  throw labelError(route.key)
}

/** Identify the link whose text could not fit beside its route. */
export function labelError(key) {
  return new LayoutError(
    `The label on ${key} has no clear space.`,
    'Shorten the label or widen the diagram.',
    { link: key },
  )
}

/** The four lines of an outline, which text inside or outside it can sit beside. */
function sidesOf({ x, y, w, h }) {
  return [
    { x, y, w, h: 0 },
    { x, y: y + h, w, h: 0 },
    { x, y, w: 0, h },
    { x: x + w, y, w: 0, h },
  ]
}

function routeOf(edge, section, offset) {
  const { startPoint, endPoint, bendPoints = [] } = section
  const points = [startPoint, ...bendPoints, endPoint].map(({ x, y }) => ({ x: x + offset, y }))
  return { key: edge.id, points, label: null }
}

/**
 * Project authored paths in source order, leaving labels clear of occupied space.
 * @param places - Where to try the text along upright links, as shares of their length.
 * @param groups - Outlines the text keeps off when it has another clear place.
 * @throws {LayoutError} When a route cuts through a plate or a label cannot fit.
 */
export function trace(edges, paths, offset, boxes, width, height, places, groups = []) {
  const routes = edges.map((edge, i) => routeOf(edge, paths[i].sections[0], offset))
  const segments = routes.flatMap(segmentsOf)
  for (const segment of segments) {
    if (boxes.some((box) => intersects(segment, box, 0))) {
      throw new LayoutError(`The link ${segment.key} crosses a plate.`, 'Widen the diagram or remove a branch.', {
        link: segment.key,
      })
    }
  }
  const obstacles = [...boxes, ...segments]
  const outlines = groups.flatMap(sidesOf)
  for (const [i, edge] of edges.entries()) {
    if (!edge.label) continue
    const { labelRight } = paths[i].sections[0]
    routes[i].label = placeLabel(routes[i], edge, obstacles, width, height, labelRight, places, outlines)
  }
  return routes
}
