/** Draws what a sequence has besides its participants: lifelines, messages and the names repeated below. */
import type { Diagram, Geometry, Moment } from '../contract.js'
import type { Plates } from './plates.js'

/** Returns the marks between the ground and the legend, participants included. */
export function sequence(view: Diagram, geometry: Geometry, moment: Moment, plates: Plates): string {
  throw new Error('not implemented: ' + view.path + geometry.width + !!moment + !!plates)
}
