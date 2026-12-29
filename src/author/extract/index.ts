/** Moves parts of a flowchart into a diagram of their own, or says what stops it. */
import { failure, type Result } from '../../contract.js'
import type { Document } from '../../markdown/index.js'
import type { Edited } from '../edits.js'
import { planMove } from './plan.js'
import { verifyMove } from './verify.js'
import { writeMove } from './write.js'

/** Which parts to move, and the part that takes their place. */
export interface Moving {
  /** The index of the parent's run in the document, as in `PartName`. */
  root: number
  /** The path of the view that has the parts. */
  view: string
  /** IDs of parts or whole groups. */
  parts: string[]
  /** The new part. Its name is the title of a group chosen on its own, or else its ID. */
  into: { id: string; label?: string }
}
/** A document with parts moved into a new view. */
export interface Extraction extends Edited {
  /** The path of the new view. */
  view: string
  /** IDs of the parts that moved, including those in a chosen group. */
  parts: string[]
  /** The links between a moved part and one that stays. `now` has the ends they are drawn between in the parent. */
  crossing: { from: string; to: string; label: string; now: { from: string; to: string } }[]
  /** Identical links without a label that became one, by their ends in the parent. */
  merged: { from: string; to: string; count: number }[]
}

/**
 * Moves parts, and the links between them, into a new view inside one part that takes their place. Links to the
 * parts that stay are drawn at both levels. Returns an error and no text when anything else would change.
 */
export function extractParts(document: Document, moving: Moving): Result<Extraction> {
  if (!Array.isArray(document?.roots))
    return failure('E_INPUT', 'Expected a compiled document.', 'Pass the document from compileDocument.')
  try {
    const plan = planMove(document, moving)
    if (!plan.ok) return plan
    const edit = writeMove(document.markdown, plan.value)
    return verifyMove(document, plan.value, edit)
  } catch (cause) {
    return failure('E_INTERNAL', 'Relay could not split this flowchart.', 'Check the diagram source.', { cause })
  }
}
