/** Finds the parts of other diagrams that the tasks of a plan change, once every diagram has compiled. */
import type { Diagnostic } from '../contract.js'
import type { Block, Root } from './document.js'

/**
 * Adds `changes` to the tasks that ask for it, or reports why a path leads nowhere.
 * @param roots - Changed in place, so this comes before the document is frozen.
 * @param fences - Every fence, so a diagram with an error of its own isn't called missing.
 */
export function resolveChanges(roots: Root[], fences: Block[], report: (problem: Diagnostic) => void): void {
  throw new Error('not implemented')
}
