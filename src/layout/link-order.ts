/** Orders what stands next to each other in a group or in the whole drawing, so that links lead ahead. */
import type { View } from '../contract.js'
import { groupsAround } from '../groups.js'

type Grouped = Pick<View, 'nodes' | 'groups' | 'edges'>

/** Everything a part or a group leads to, by any number of links. */
function reachOf(id: string, targets: Map<string, Set<string>>) {
  const reached = new Set<string>()
  const waiting = [id]
  for (let next = waiting.pop(); next !== undefined; next = waiting.pop())
    for (const to of targets.get(next)!) if (!reached.has(to)) {
      reached.add(to)
      waiting.push(to)
    }
  return reached
}

/** Moves what a link leads to behind where it starts, and nothing else. Links in a circle move nothing. */
function sorted(ids: string[], targets: Map<string, Set<string>>): string[] {
  const reach = new Map(ids.map((id) => [id, reachOf(id, targets)]))
  const waiting = [...ids]
  const order: string[] = []
  while (waiting.length) {
    const next = waiting.findIndex((id) => !waiting.some((other) => reach.get(other)!.has(id) && !reach.get(id)!.has(other)))
    order.push(...waiting.splice(next, 1))
  }
  return order
}

/**
 * Orders the parts so that a link leads to a later one, when no other link leads back. A link into a group counts for
 * the whole group, because the engine places it as one.
 *
 * @param applies - Whether to order this part or group and what stands next to it.
 * @returns The parts of a group next to each other, or the same list when nothing moved.
 */
export function inLinkOrder(
  { nodes, groups, edges }: Grouped, applies: (id: string) => boolean = () => true,
): View['nodes'] {
  /** From the outermost group in. */
  const paths = new Map([...nodes, ...groups].map(({ id }) => [id, [...groupsAround(groups, id).toReversed(), id]]))
  let hasMoved = false
  function within(members: View['nodes'], depth: number): View['nodes'] {
    const childOf = (id: string) => paths.get(id)![depth]
    const inside = Map.groupBy(members, ({ id }) => childOf(id))
    const ids = [...inside.keys()]
    const targets = new Map(ids.map((id) => [id, new Set<string>()]))
    for (const { from, to } of edges) {
      const [a, b] = [childOf(from), childOf(to)]
      if (a !== b && targets.has(a) && targets.has(b)) targets.get(a)!.add(b)
    }
    const order = applies(ids[0]) ? sorted(ids, targets) : ids
    if (order.some((id, i) => id !== ids[i])) hasMoved = true
    return order.flatMap((id) => {
      const own = inside.get(id)!
      return own[0].id === id ? own : within(own, depth + 1)
    })
  }
  const ordered = nodes.length ? within(nodes, 0) : nodes
  return hasMoved ? ordered : nodes
}
