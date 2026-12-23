/** The legend of a Gantt chart: only the marks that are in the drawing. */
import type { Diagram } from '../contract.js'
import type { legend } from './legend.js'
import type { Plates } from './plates.js'

export function planLegend(
  view: Diagram,
  layout: 'wide' | 'compact',
  plates: Plates,
  left: number,
  top: number,
  width: number,
): ReturnType<typeof legend> {
  throw new Error('not implemented')
}
