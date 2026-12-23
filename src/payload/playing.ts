/** What the explorer reads before it opens any view. */
import type { Result } from '../contract.js'
import { indexRule, type ViewIndex } from './views.js'
import { decode } from './wire.js'

export type { ViewIndex } from './views.js'

/** Reject a broken root independently of all other figures on the page. */
export function decodeIndex(text: unknown): Result<ViewIndex> {
  return decode(indexRule, text)
}
