/** Places a sequence diagram by arithmetic: a column for each participant and a row for each message. */
import type { Geometry, View } from '../contract.js'
import type { Fit } from './fit.js'

/**
 * Lays out a sequence at one column width. The same view and width always give the same whole pixels.
 *
 * @throws {LayoutError} When a name or a message can't be wrapped into its column.
 */
export function layoutSequence(view: View, width: number): { geometry: Geometry; fit: Fit } {
  throw new Error('not implemented: ' + view.path + width)
}
