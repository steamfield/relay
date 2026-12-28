/** Finds the horizontal extent of a drawing on a page. */
import type { Diagram, View, Geometry } from '../contract.js'
import { wordsWidth } from './legend.js'

/** Room for the longest entry Relay writes in a state diagram's legend, which is under the drawing. */
const stateLegend = 212

/** Trim only provably blank margins in articles. Keep standalone export dimensions exact. */
export function windowFor(view: View & Pick<Diagram, 'legend'>, geometry: Geometry) {
  // The words at the ends of a link between tables can reach past every part, so that drawing isn't trimmed.
  if (view.type && view.type !== 'state') return { x: 0, width: geometry.width }
  if (geometry.routes.some((r) => r.messages?.some((m) => !m.y))) return { x: 0, width: geometry.width }
  let left = geometry.width,
    right = 0
  function span(x: number, w: number) {
    left = Math.min(x, left)
    right = Math.max(x + w, right)
  }
  for (const rect of [...geometry.boxes, ...geometry.groups]) span(rect.x, rect.w)
  // What a join says can reach further than any part. It starts where arrivedAt puts it, and "12 of 12 here" is 113 px.
  // The number is written out, because importing it would add a file to every page.
  for (const { id, x, w, h } of view.type === 'state' && view.story ? geometry.boxes : [])
    if (view.nodes.some((node) => node.id === id && node.mark === 'join')) h > w ? span(x + w / 2 - 39, 113) : span(x, w + 121)
  for (const route of geometry.routes) {
    for (const point of route.points) span(point.x, 0)
    for (const note of route.messages ?? []) {
      const half = note.width / 2
      span(note.x - half, half * 2)
    }
    if (route.label) {
      const label = view.edges.find((e) => e.id === route.key)!.label
      const lines = route.label.lines ?? [label]
      const half = Math.max(...lines.map((line) => Array.from(line).length)) * 10
      span(route.label.x - half, 2 * half)
    }
  }
  const x = Math.max(0, Math.floor(left) - 10)
  const width = Math.min(geometry.width, Math.ceil(right) + 10) - x
  const { legend = [] } = view
  const least = view.type === 'state' && (legend.length || view.nodes.some((node) => node.mark))
    ? Math.min(Math.max(stateLegend, ...legend.map(({ label }) => wordsWidth(label))), geometry.width) : 0
  if (width >= least) return { x, width }
  return { x: Math.min(x, geometry.width - least), width: least }
}
