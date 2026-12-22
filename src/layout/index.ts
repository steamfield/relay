/** Public measured-layout boundary. */
import { success, type Geometry, type Result, type View } from '../contract.js'
import { place } from './place.js'

/** Place an already resolved graph once, retaining a useful location on route failure. */
export async function layout(view: View, width: number): Promise<Result<Geometry>> {
  const placed = await place(view, width)
  return placed.ok ? success(placed.value.geometry) : placed
}
