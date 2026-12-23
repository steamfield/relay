/** Finds the marks of a state diagram and gives them IDs that no author can write. */
import type { Mark } from '../../contract.js'

/**
 * The ID of the start or the end of a level.
 *
 * @param scope - The composite state it's in. Left out at the top.
 * @returns Such as `start of diagram` or `end of Shipping`.
 */
export function markId(_mark: Extract<Mark, 'start' | 'end'>, _scope?: string): string {
  throw new Error('not implemented')
}
