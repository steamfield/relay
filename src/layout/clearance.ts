/** Verify the geometry after mirroring, diamond attachment and branch label placement. */
import { endsOf, type Geometry, type Point, type View } from '../contract.js'
import { reach } from '../outline.js'
import { LayoutError } from './error.js'
import { sizeOf, textArea } from './type.mjs'

interface Area extends Point {
  w: number
  h: number
}
interface Segment extends Area {
  key: string
}

function intersects(a: Area, b: Area, gap: number) {
  return a.x < b.x + b.w + gap && a.x + a.w + gap > b.x && a.y < b.y + b.h + gap && a.y + a.h + gap > b.y
}

function conflict(link: string, obstacle: string): never {
  throw new LayoutError(
    'The route ' + link + ' needs more room near ' + obstacle + '.',
    'Widen the diagram, shorten the label or reduce the number of branches.',
    { link },
  )
}

function sharesLane(a: Segment, b: Segment) {
  if (a.h === 0 && b.h === 0) return a.y === b.y && Math.max(a.x, b.x) < Math.min(a.x + a.w, b.x + b.w)
  if (a.w === 0 && b.w === 0) return a.x === b.x && Math.max(a.y, b.y) < Math.min(a.y + a.h, b.y + b.h)
  return false
}

/** @throws {LayoutError} If a label, bend or terminal overlaps another element. */
export function verify(view: View, geometry: Geometry) {
  const { boxes, groups, routes } = geometry
  const headings = groups.map((g) => ({
    id: g.id,
    x: g.headingX,
    y: g.headingY - 14,
    w: g.headingWidth,
    h: 19,
  }))
  const obstacles = [...boxes, ...headings]
  // A link that ends on a group can pass its heading closer than others do. It stops at the outline above it.
  const isHeading = new Set<Area>(headings)
  const segments: Segment[] = []
  for (const [i, route] of routes.entries()) {
    const { points, key } = route
    if (points.length < 2) conflict(key, 'its endpoints')
    const { from, to } = view.edges[i]
    const ends = endsOf(view.edges[i])
    const atStart = Math.max(12, reach[ends.from])
    const atEnd = Math.max(12, reach[ends.to])
    const straight = points.length === 2 ? reach[ends.from] + reach[ends.to] + 2 : 0
    const own = (o: { id: string }) => o.id === from || o.id === to
    const unrelated = obstacles.filter((o) => !own(o) || isHeading.has(o))
    for (const [j, b] of points.slice(1).entries()) {
      const a = points[j]
      const w = Math.abs(a.x - b.x),
        h = Math.abs(a.y - b.y)
      const least = Math.max(straight, j === 0 ? atStart : 0, j === points.length - 2 ? atEnd : 0)
      if (w + h < least) conflict(key, 'its terminal')
      const segment = { key, w, h, x: Math.min(a.x, b.x), y: Math.min(a.y, b.y) }
      for (const obstacle of unrelated)
        if (intersects(segment, obstacle, own(obstacle) ? 6 : 8)) conflict(key, obstacle.id)
      for (const other of segments) if (sharesLane(segment, other)) conflict(key, other.key)
      segments.push(segment)
    }
  }
  const occupied: Area[] = [...obstacles, ...segments]
  for (const [i, { key, label }] of routes.entries()) {
    if (!label) continue
    const area = textArea(label, sizeOf(label.lines ?? [view.edges[i].label]))
    if (occupied.some((o) => intersects(area, o, 5))) conflict(key, 'its label')
    occupied.push(area)
  }
}
