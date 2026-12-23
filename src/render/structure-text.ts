/** Writes each link of a state diagram as a sentence, for its text version. */
import type { Diagram } from '../contract.js'

/** In source order, such as "Placed goes to Paid: card approved." */
export function linkSentences(_view: Diagram): string[] {
  throw new Error('not implemented')
}
