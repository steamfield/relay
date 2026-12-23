/** Which parts of a view count as its own. */
import type { Part } from './contract.js'

/** Whether a part belongs to the system a view draws: not a neighbor from outside, and not a note. */
export const isOwnPart = ({ outside, shape }: Pick<Part, 'outside' | 'shape'>) => !outside && shape !== 'note'
