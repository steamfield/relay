/** Keeps room above and below a drawing for link text of several lines, and takes off what stayed blank. */
import { textArea } from './type.mjs'

/** The blank edge above and below a drawing. */
const margin = 12

/** How much taller the tallest link text is than one line. */
export const tallest = (edges) => Math.max(0, ...edges.map(({ text }) => text?.rise ?? 0))

/** Moves everything up to the usual edge. A drawing whose link text takes one line each stays as it is. */
export function trim(geometry, edges, counts = []) {
  if (!tallest(edges)) return geometry
  const { boxes, groups, routes } = geometry
  const labels = routes.flatMap(({ label }) => label ?? [])
  const texts = routes.flatMap(({ label }, i) => (label ? [textArea(label, edges[i].text)] : []))
  const points = routes.flatMap((route) => route.points)
  const drawn = [...boxes, ...groups, ...texts, ...points, ...counts]
  const top = Math.min(...drawn.map(({ y }) => y)) - margin
  const bottom = Math.max(...drawn.map(({ y, h = 0 }) => y + h)) + margin
  for (const placed of [...boxes, ...groups, ...points, ...labels]) placed.y -= top
  for (const group of groups) group.headingY -= top
  return { ...geometry, height: bottom - top }
}
