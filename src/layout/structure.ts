/** Lays out a state diagram: tries the arrangements for its width in order, and takes the first that fits. */
import type { View } from '../contract.js'
import type { Arrangement } from './fit.js'

/** @throws {LayoutError} When no arrangement can draw this view. */
export async function layoutStructure(_view: View, _width: number): Promise<Arrangement> {
  throw new Error('not implemented')
}
