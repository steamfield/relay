/** Writes the text version of a state diagram's story, and which parts a phone shows in each step. */
import type { Diagram, View } from '../contract.js'
import { account } from './account.js'

/** The counterpart of `account` for a state diagram, where a step says which state something is in. */
export function stateAccount(view: View): Pick<Diagram, 'focus' | 'transcript'> {
  return account(view)
}
