/** Associate each decision label with its branch near the choice, before a long bypass. */
import type { Geometry, Point, Route } from '../contract.js'
import { piecesOf } from './areas.js'
import type { Area, MeasuredView, TextSize } from './measured.js'
import { textArea } from './type.mjs'

/** What this reads and changes of a drawing. Its links need no distances yet. */
type Labeled = Pick<Geometry, 'width' | 'height' | 'boxes' | 'groups'> & { routes: Pick<Route, 'points' | 'label'>[] }

function* candidates(points: Point[], { w, rise }: Pick<TextSize, 'w' | 'rise'>): Generator<Point> {
  for (const [i, b] of points.slice(1).entries()) {
    const a = points[i]
    const dx = b.x - a.x,
      dy = b.y - a.y
    if (Math.abs(dx) > w + 32) {
      const x = a.x + Math.sign(dx) * Math.min(Math.abs(dx) / 2, w / 2 + 30)
      yield { x, y: a.y - 10 - rise }
      yield { x, y: a.y + 20 }
    } else if (Math.abs(dy) >= 40) {
      const y = a.y + Math.sign(dy) * Math.min(Math.abs(dy) / 2, 42 + rise / 2) + 4 - rise / 2
      yield { x: a.x - w / 2 - 10, y }
      yield { x: a.x + w / 2 + 10, y }
    }
  }
}

function clear({ x, y, w, h }: Area, geometry: Labeled, obstacles: Area[]): boolean {
  if (x < 5 || x + w > geometry.width - 5 || y < 5 || y + h > geometry.height - 5) return false
  return !obstacles.some((b) => x < b.x + b.w + 6 && x + w > b.x - 6 && y < b.y + b.h + 6 && y + h > b.y - 6)
}

/** Prefer a clear early segment to a label near the ultimate destination. */
export function labelBranches(geometry: Labeled, view: MeasuredView, decisions: Set<string>): void {
  const { boxes, groups, routes } = geometry
  const headings = groups.map((g) => ({ x: g.headingX, y: g.headingY - 14, w: g.headingWidth, h: 18 }))
  const obstacles: Area[] = [...boxes, ...headings, ...routes.flatMap(({ points }) => piecesOf(points))]
  const labels = routes.map(({ label }, i) => {
    const { text } = view.edges[i]
    return label && text ? textArea(label, text) : undefined
  })
  for (const [i, route] of routes.entries()) {
    const { label: written, text, from } = view.edges[i]
    if (!written || !text || !decisions.has(from)) continue
    const others = obstacles.concat(labels.flatMap((area, j) => (area && j !== i ? [area] : [])))
    for (const label of candidates(route.points, text)) {
      const rect = textArea(label, text)
      if (!clear(rect, geometry, others)) continue
      labels[i] = rect
      route.label = { ...route.label, ...label }
      break
    }
  }
}
