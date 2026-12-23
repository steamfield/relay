/**
 * What a page loads for a Gantt chart. It takes no value from a module the first download already has, because
 * the bundler would then split that download in one more place, and it has a limit in bytes.
 */
import type { Still } from './playable.js'

/** Adds what a Gantt chart does on a page. The chart is complete without it, so it adds nothing yet. */
export const gantt: Still = () => () => {}
