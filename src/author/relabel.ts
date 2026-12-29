/** Changes the name a part shows, in every view that writes it the same way. */
import { failure, type Result } from '../contract.js'
import type { Document } from '../markdown/index.js'
import type { Edited } from './edits.js'
import type { PartName } from './mentions.js'

/**
 * Changes a part's name and leaves its ID and links alone. A view that calls the same part something else keeps
 * its own words.
 */
export function relabelPart(document: Document, part: PartName, label: string): Result<Edited> {
  return failure('E_UNSUPPORTED', 'Not written yet.', 'Wait for it.')
}
