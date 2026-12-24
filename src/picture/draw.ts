/** Lets Mermaid draw a picture, in the first arrangement whose text can be read in the column. */
import type { Geometry, View } from '../contract.js'
import type { Fit } from '../layout/fit.js'

/** A phone gets an arrangement of its own. An article as narrow as a phone keeps the one its author chose. */
export type PictureMode = 'wide' | 'phone'

/**
 * Draws a view that `checkPicture` accepted.
 *
 * @throws {LayoutError} If Mermaid can't draw it, or what it drew is too large.
 */
export async function layoutPicture(
  view: View,
  width: number,
  mode: PictureMode,
): Promise<{ geometry: Geometry; fit: Fit }> {
  await import('./mermaid.js')
  throw new Error('not implemented')
}
