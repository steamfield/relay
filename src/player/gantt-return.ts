/** The way back to a task: the button, and one entry in the browser's history for each jump. */
import type { sessions as Sessions } from './playable.js'
import type { Departure } from './gantt-visit.js'

/** Adds the entry for a jump, with the same address. */
export function leave(departure: Departure) {
  // Lane 3b.
}

/** Returns from the visit under way, for the button in the line. */
export function back() {
  throw new Error('not implemented')
}

/**
 * Listens to the browser's Back and Forward while the page has a plan. Every plan calls it when it's shown.
 *
 * @param arriveAgain - Goes where a task leads without adding an entry, for Forward.
 * @returns What a plan calls when it's hidden. The listener stays while any plan is on the page.
 */
export function watch(sessions: typeof Sessions, arriveAgain: (departure: Departure) => void): () => void {
  // Lane 3b.
  return () => {}
}
