/** The way from a system to a task that will change it, and back. */
import type { sessions as Sessions } from './playable.js'

/** A jump that didn't start in a plan. The browser's Back and Forward call it. */
export interface Way {
  /** Returns the reader to where they left, without adding an entry. */
  back(): void
  /** Goes there again, without adding an entry. */
  again(): void
}

/**
 * Follows the links under a drawing, wherever they are on the page. A plan inside the system it changes may not
 * have been shown yet, so this can't wait for one. Calling it again adds nothing.
 */
export function listen(sessions: typeof Sessions) {
  // Lane 4c.
}
