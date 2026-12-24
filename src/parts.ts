/** Which parts of a view count as its own, and what a view holds. */
import type { DiagramType, Inside, Part, View } from './contract.js'
import { pictureNames } from './picture/kinds.js'

/** Whether a part belongs to the system a view draws: not a neighbor from outside, a note or a mark. */
export const isOwnPart = ({ outside, shape, mark }: Pick<Part, 'outside' | 'shape' | 'mark'>) =>
  !outside && shape !== 'note' && !mark

/** What the part or group that opens this view says is in it. */
export function contentsOf({ type, nodes, edges, picture }: Pick<View, 'type' | 'nodes' | 'edges' | 'picture'>): Inside {
  if (type === 'picture') return { type, count: 1, name: pictureNames[picture!.kind] }
  if (type === 'sequence') return { type, count: edges.length }
  // The round parts are interfaces written as `bar ()-- foo`, which have a name and nothing else.
  if (type === 'class') return { type, count: nodes.filter((part) => isOwnPart(part) && part.shape !== 'round').length }
  return { type: type ?? 'flowchart', count: nodes.filter(isOwnPart).length }
}

const isSystem = (type: DiagramType) => type === 'flowchart' || type === 'sequence'

/**
 * Whether an ID in a diagram that opens from a part can mean a neighbor of that part. A state, a table or a
 * class isn't a part of a system, so in a diagram of another type the same word is a coincidence. A task is
 * never a neighbor, not even in another plan, and nothing in a picture can be named.
 */
export const shareParts = (outer: DiagramType, inner: DiagramType) =>
  (outer === inner && outer !== 'gantt' && outer !== 'picture') || (isSystem(outer) && isSystem(inner))
