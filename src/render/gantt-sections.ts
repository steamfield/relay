/** A long plan on a phone: several windows on one drawing, in sections that open without a script. */
import type { Diagram } from '../contract.js'

/**
 * Writes the element that stands for the compact drawing when its geometry has `sections`.
 * @param id - The ID of the figure it belongs to.
 */
export function sectioned(view: Diagram, id: string, theme: 'light' | 'dark'): string {
  throw new Error('not implemented')
}
