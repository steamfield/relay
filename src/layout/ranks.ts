/** Sorts the parts of a flowchart into rows, each after the parts that link to it. */
import type { Part, View } from '../contract.js'
import { partsWithin } from '../groups.js'

/** The links between parts that decide their order. A link to a group counts for every part in it. */
function orderingLinks({ groups, edges }: View) {
  const parts = new Map(groups.map(({ id }) => [id, partsWithin(groups, id)]))
  const partsOf = (id: string) => parts.get(id) ?? [id]
  return edges.flatMap(({ from, to }) => {
    const [sources, targets] = [partsOf(from), partsOf(to)]
    // A loop, or a link between a group and its own part, puts nothing after anything.
    if (sources.some((id) => targets.includes(id))) return []
    return sources.flatMap((source) => targets.map((target) => ({ from: source, to: target })))
  })
}

/** The rows from the first to the last, or null when links go around in a circle. */
export const ranks = (view: View): Part[][] | null => peel(view, () => null)

/** The rows from the first to the last. In a circle, the part an author declared first comes first. */
export const ranksThroughCircles = (view: View): Part[][] => peel(view, (left) => left.slice(0, 1))!

/** Takes away the parts that no remaining part links to, row by row. */
function peel(view: View, inCircle: (left: Part[]) => Part[] | null): Part[][] | null {
  const remaining = new Set(view.nodes.map(({ id }) => id))
  const layers = []
  const links = orderingLinks(view)
  while (remaining.size) {
    const blocked = new Set(links.filter(({ from }) => remaining.has(from)).map(({ to }) => to))
    const left = view.nodes.filter(({ id }) => remaining.has(id))
    const free = left.filter(({ id }) => !blocked.has(id))
    const row = free.length ? free : inCircle(left)
    if (!row) return null
    layers.push(row)
    for (const { id } of row) remaining.delete(id)
  }
  return layers
}
