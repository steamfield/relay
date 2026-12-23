/** Explains the marks a state diagram uses, under the map. */
import type { Diagram } from '../contract.js'
import type { Plates } from './plates.js'

/** @param width - What the page shows. Entries wrap to it. */
export function stateLegend(
  _view: Diagram,
  _plates: Plates,
  _left: number,
  _top: number,
  _width: number,
): { markup: string; height: number } {
  throw new Error('not implemented')
}
