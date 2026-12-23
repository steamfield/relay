/** Who is in which group, at any depth, and what a view can name. */
import type { Edge, Group, Part, View } from './contract.js'

/** Enough of a view to follow its groups. An index has this much, and so does a whole view. */
interface Grouped {
  groups: Pick<Group, 'id' | 'nodes' | 'parent'>[]
  edges: Pick<Edge, 'from' | 'to'>[]
}
/** In a state diagram, a part can be a mark. An index only says that it is one. */
type Marked = { nodes: { id: string; mark?: unknown }[] }

/** The groups around a part or a group, from the inside out, without itself. */
export function groupsAround(groups: Grouped['groups'], id: string): string[] {
  const around: string[] = []
  let next = groups.find((group) => group.id === id)?.parent ?? groups.find((group) => group.nodes.includes(id))?.id
  while (next !== undefined && !around.includes(next)) {
    around.push(next)
    next = groups.find((group) => group.id === next)?.parent
  }
  return around
}

/** Every part in a group, at any depth. For a part, just that part. */
export function partsWithin(groups: Grouped['groups'], id: string): string[] {
  const inside = groups.filter((group) => group.id === id || groupsAround(groups, group.id).includes(id))
  return inside.length ? inside.flatMap((group) => group.nodes) : [id]
}

/**
 * The parts and groups outside a part or a group that have a link to it. A link to something inside it counts,
 * and so does a link to a group around it, except from within that group. A mark, such as a start, is never a
 * neighbor: every state diagram has its own, under the same ID.
 */
export function neighborsOf({ nodes, groups, edges }: Grouped & Marked, id: string): Set<string> {
  const isWithin = (end: string, place: string) => end === place || groupsAround(groups, end).includes(place)
  const around = groupsAround(groups, id)
  const reaches = (end: string, other: string) =>
    isWithin(end, id) ? !isWithin(other, id) && !around.includes(other) : around.includes(end) && !isWithin(other, end)
  const outside = new Set<string>()
  for (const { from, to } of edges) {
    if (reaches(from, to)) outside.add(to)
    if (reaches(to, from)) outside.add(from)
  }
  for (const node of nodes) if (node.mark) outside.delete(node.id)
  return outside
}

/** What a link or a send can end on, with the name of each: parts and groups. */
export function linkEnds({ nodes, groups }: Pick<View, 'nodes' | 'groups'>): Map<string, string> {
  return new Map([...nodes, ...groups].map(({ id, label }) => [id, label]))
}

/** What can have a state, an owner, rows or a kind: parts, and never a group. */
export function stateTargets({ nodes }: Pick<View, 'nodes'>): Map<string, Part> {
  return new Map(nodes.map((node) => [node.id, node]))
}
