/** Associate each decision label with its branch near the choice, before a long bypass. */
import { textArea } from './type.mjs'

function segments(route) {
  return route.points.slice(1).map(({ x, y }, i) => {
    const a = route.points[i]
    return { x: Math.min(x, a.x), y: Math.min(y, a.y), w: Math.abs(x - a.x), h: Math.abs(y - a.y) }
  })
}

function* candidates(route, { w, rise }) {
  for (const [i, b] of route.points.slice(1).entries()) {
    const a = route.points[i]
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

function clear({ x, y, w, h }, geometry, obstacles) {
  if (x < 5 || x + w > geometry.width - 5 || y < 5 || y + h > geometry.height - 5) return false
  return !obstacles.some((b) => x < b.x + b.w + 6 && x + w > b.x - 6 && y < b.y + b.h + 6 && y + h > b.y - 6)
}

/** Prefer a clear early segment to a label near the ultimate destination. */
export function labelBranches(geometry, view, decisions) {
  const { boxes, groups, routes } = geometry
  const headings = groups.map((g) => ({ x: g.headingX, y: g.headingY - 14, w: g.headingWidth, h: 18 }))
  const obstacles = [...boxes, ...headings, ...routes.flatMap(segments)]
  const labels = routes.map((r, i) => r.label && textArea(r.label, view.edges[i].text))
  for (const [i, route] of routes.entries()) {
    const edge = view.edges[i]
    if (!edge.label || !decisions.has(edge.from)) continue
    const others = obstacles.concat(labels.filter((l, j) => l && j !== i))
    for (const label of candidates(route, edge.text)) {
      const rect = textArea(label, edge.text)
      if (!clear(rect, geometry, others)) continue
      labels[i] = rect
      route.label = { ...route.label, ...label }
      break
    }
  }
}
