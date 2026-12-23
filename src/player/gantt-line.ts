/** The line above the system a reader arrived in: which task changes what, and the way back. */
import type { Visit } from './gantt-visit.js'

/**
 * Makes "Move to the new card provider changes Payments and Card provider, 11 to 22 January", with a button.
 *
 * @param back - Returns to the plan.
 * @param show - Brings a part into sight. It gets the part's ID.
 */
export function line(visit: Visit, back: () => void, show: (part: string) => void): HTMLElement {
  throw new Error('not implemented')
}
