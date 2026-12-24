/** The line under a drawing that says which tasks of a plan will change it. */
import type { Planned } from '../contract.js'

/** How many tasks the line names. More would push the caption off the screen. */
export const plannedShown = 3

/**
 * Writes the line between the map and the caption, or nothing for a view that no task changes.
 * @param planned - In the order of their dates.
 */
export function plannedLine(planned: Planned[] = []): string {
  // Lane 4b.
  return ''
}

/** Writes the tasks the line only counts, for the text version, or nothing when the line names them all. */
export function plannedRest(planned: Planned[] = []): string {
  // Lane 4b.
  return ''
}
