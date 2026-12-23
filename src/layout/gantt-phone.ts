/** Places a plan with each name above a strip as wide as the drawing, and says what a closed section shows. */
import type { Geometry, View } from '../contract.js'
import type { Axis } from './gantt-axis.js'

/** Places a plan in a narrow column. Past 12 tasks it has sections that open. */
export function layoutPhone(view: View, axis: Axis, width: number): Geometry {
  throw new Error('not implemented')
}
