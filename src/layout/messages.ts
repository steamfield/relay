/** Place delivery labels beside a clear lane. Crowded lanes get a keyed line below the drawing. */
import { oneLine } from '../contract.js'
import type { Geometry, Point, View } from '../contract.js'
import { linkEnds } from '../groups.js'
import { labelWidth, ownerText, sizeOf, textArea } from './type.mjs'

interface Area extends Point {
  w: number
  h: number
}

function obstacles(view: View, geometry: Geometry) {
  const areas: Area[] = [
    ...geometry.boxes,
    ...geometry.groups.map((g) => ({ x: g.headingX, y: g.headingY - 14, w: g.headingWidth, h: 19 })),
  ]
  for (const route of geometry.routes) {
    if (route.label) {
      const lines = route.label.lines ?? [view.edges.find((e) => e.id === route.key)!.label]
      areas.push(textArea(route.label, sizeOf(lines)))
    }
    for (const [i, b] of route.points.slice(1).entries()) {
      const a = route.points[i]
      areas.push({
        x: Math.min(a.x, b.x),
        y: Math.min(a.y, b.y),
        w: Math.abs(a.x - b.x),
        h: Math.abs(a.y - b.y),
      })
    }
  }
  return areas
}

function beside(geometry: Geometry, areas: Area[], points: Point[], w: number, loop: boolean) {
  for (const [i, b] of points.slice(1).entries()) {
    const a = points[i],
      cx = (a.x + b.x) / 2,
      cy = (a.y + b.y) / 2
    const places: Point[] = []
    if (a.y === b.y && Math.abs(a.x - b.x) > w + 36)
      places.push({ x: cx, y: a.y - 10 }, { x: cx, y: a.y + 20 })
    if (a.x === b.x && Math.abs(a.y - b.y) > (loop ? 12 : 42))
      places.push({ x: a.x + w / 2 + 11, y: cy + 4 }, { x: a.x - w / 2 - 11, y: cy + 4 })
    for (const { x, y } of places) {
      if (x - w / 2 < 6 || x + w / 2 > geometry.width - 6 || y < 16 || y + 6 > geometry.height) continue
      if (
        areas.some(
          (r) => r.x < x + w / 2 + 6 && r.x + r.w > x - w / 2 - 6 && r.y < y + 10 && r.y + r.h > y - 18,
        )
      )
        continue
      areas.push({ x: x - w / 2, y: y - 12, w, h: 16 })
      return { x, y }
    }
  }
}

/** Latest transfer per physical route wins. Earlier hops remain in the transcript. */
export function messages(view: View, geometry: Geometry) {
  if (!view.story) return
  const fixed = obstacles(view, geometry)
  const ends = linkEnds(view)
  const nameOf = (id: string) => oneLine(ends.get(id)!)
  for (const step of view.story.steps) {
    const areas = [...fixed]
    const active = new Map(step.timed.flatMap((phase) => phase.transfers).map((t) => [t.key, t]))
    for (const t of active.values()) {
      if (!t.label) continue
      const route = geometry.routes.find((r) => r.key === t.key)!
      const spot = beside(geometry, areas, route.points, labelWidth(t.label), t.from === t.to)
      const note = spot
        ? { ...spot, lines: [t.label] }
        : {
            x: 0,
            y: 0,
            lines: [
              ...ownerText(nameOf(t.from) + ' → ' + nameOf(t.to), geometry.width - 28),
              ...ownerText(t.label, geometry.width - 28),
            ],
          }
      route.messages ??= []
      route.messages.push({ step: step.id, width: spot ? labelWidth(t.label) : 0, ...note })
    }
  }
}
