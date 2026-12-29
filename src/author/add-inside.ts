/** Writes a diagram inside a part, with a starter for an author to type over. */
import { failure, type Result, type Span } from '../contract.js'
import type { Document } from '../markdown/index.js'
import type { Edited } from './edits.js'
import type { PartName } from './mentions.js'

/** What kind of diagram to put inside a part. */
export interface Inside {
  type: 'flowchart' | 'sequence' | 'state' | 'er' | 'class'
  /** The parts around it to draw, by ID. The ones it's linked to by default. Only for a flowchart or a sequence. */
  neighbors?: string[]
}
/** A document with a new view in it. */
export interface AddedView extends Edited {
  /** The path of the new view. */
  view: string
  /** The starter's words in the new Markdown, for an author to type over. */
  select: Span
}

/** Puts a new view inside a part that has none, right after the diagram the part is in. */
export function addInside(document: Document, part: PartName, inside: Inside): Result<AddedView> {
  return failure('E_UNSUPPORTED', 'Not written yet.', 'Wait for it.')
}
