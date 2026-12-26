/** Verify the geometry after mirroring, diamond attachment and branch label placement. */
import { endsOf, type Geometry, type View } from '../contract.js'
import { reach } from '../outline.js'
import { drawnHeading, near, piecesOf } from './areas.js'
import { LayoutError } from './error.js'
import type { Area } from './measured.js'
import { sizeOf, textArea } from './type.mjs'

interface Segment extends Area {
  key: string
  from: string
  to: string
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

/** What a state diagram may do that a flowchart may not. */
export interface Allowances {
  /** Links that end on this mark run together where they meet it. */
  isShared?(id: string): boolean
  /** Text can sit on its own link. It still keeps off every other one. */
  onOwnLink?: boolean
}

/** @throws {LayoutError} If a label, bend or terminal overlaps another element. */
export function verify(view: View, geometry: Geometry, { isShared, onOwnLink }: Allowances = {}) {
  const { boxes, groups, routes } = geometry
  const headings = groups.map((group) => ({ id: group.id, ...drawnHeading(group) }))
  const obstacles = [...boxes, ...headings]
  // A link that ends on a group can pass its heading closer than others do. It stops at the outline above it.
  const isHeading = new Set<Area>(headings)
  const segments: Segment[] = []
  const runsTogether = (a: Segment, b: Segment) =>
    !!isShared && ((a.from === b.from && isShared(a.from)) || (a.to === b.to && isShared(a.to)))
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
    for (const [j, piece] of piecesOf(points).entries()) {
      const least = Math.max(straight, j === 0 ? atStart : 0, j === points.length - 2 ? atEnd : 0)
      if (piece.w + piece.h < least) conflict(key, 'its terminal')
      const segment = { key, from, to, ...piece }
      for (const obstacle of unrelated)
        if (near(segment, obstacle, own(obstacle) ? 6 : 8)) conflict(key, obstacle.id)
      for (const other of segments)
        if (sharesLane(segment, other) && !runsTogether(segment, other)) conflict(key, other.key)
      segments.push(segment)
    }
  }
  const texts: Area[] = []
  for (const [i, { key, label }] of routes.entries()) {
    if (!label) continue
    const area = textArea(label, sizeOf(label.lines ?? [view.edges[i].label]))
    const links = onOwnLink ? segments.filter((segment) => segment.key !== key) : segments
    if ([...obstacles, ...links, ...texts].some((o) => near(area, o, 5))) conflict(key, 'its label')
    texts.push(area)
  }
}
