/** Which parts of a view count as its own, and what a view holds. */
import type { Inside, Part, View } from './contract.js'

/** Whether a part belongs to the system a view draws: not a neighbor from outside, and not a note. */
export const isOwnPart = ({ outside, shape }: Pick<Part, 'outside' | 'shape'>) => !outside && shape !== 'note'

/** What the part or group that opens this view says is in it. */
export function contentsOf({ type, nodes, edges }: Pick<View, 'type' | 'nodes' | 'edges'>): Inside {
  if (type === 'sequence') return { type, count: edges.length }
  return { type: 'flowchart', count: nodes.filter(isOwnPart).length }
}
