/** Validates what a published page carries about a sequence diagram. */
import type { Diagram, Sequence, SequenceGeometry, View } from '../contract.js'
import type { Rule } from './check.js'

// TODO(lane 1/d): none of these checks anything yet. They let the drawing be tested before the format is.

/** Checks the items of a sequence by themselves. It limits their depth before it goes into any. */
export const sequenceRule: Rule<Sequence> = (input) => input as Sequence

/** Checks the numbers and text of a sequence's geometry by themselves. */
export const sequenceGeometry: Rule<SequenceGeometry> = (input) => input as SequenceGeometry

/** Checks that items, parts, messages and both layouts agree. @throws Invalid at the first thing that doesn't. */
export function checkSequence(_view: View, _layouts: Diagram['layouts']): void {}
