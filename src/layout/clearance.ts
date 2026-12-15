/** Verify the geometry after mirroring, diamond attachment and branch label placement. */
import type { Geometry, Point, View } from '../contract.js'
import { LayoutError } from './error.js'
import { labelWidth } from './type.mjs'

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
  const segments: Segment[] = []
  for (const [i, route] of routes.entries()) {
    const { points, key } = route
    if (points.length < 2) conflict(key, 'its endpoints')
    const { from, to } = view.edges[i]
    const unrelated = obstacles.filter((o) => o.id !== from && o.id !== to)
    for (const [j, b] of points.slice(1).entries()) {
      const a = points[j]
      const w = Math.abs(a.x - b.x),
        h = Math.abs(a.y - b.y)
      if ((j === 0 || j === points.length - 2) && w + h < 12) conflict(key, 'its terminal')
      const segment = { key, w, h, x: Math.min(a.x, b.x), y: Math.min(a.y, b.y) }
      for (const obstacle of unrelated) if (intersects(segment, obstacle, 8)) conflict(key, obstacle.id)
      for (const other of segments) if (sharesLane(segment, other)) conflict(key, other.key)
      segments.push(segment)
    }
  }
  const occupied: Area[] = [...obstacles, ...segments]
  for (const [i, { key, label }] of routes.entries()) {
    if (!label) continue
    const w = labelWidth(view.edges[i].label)
    const area = { x: label.x - w / 2, y: label.y - 12, w, h: 16 }
    if (occupied.some((o) => intersects(area, o, 5))) conflict(key, 'its label')
    occupied.push(area)
  }
}
