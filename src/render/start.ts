/** Says where a page without a script opens a flowchart that is wider than a phone. */
import type { Diagram } from '../contract.js'
import { windowFor } from './window.js'

/** The column of a phone, as its layout has it. */
const phoneColumn = 328
/** What shows to the left of the first part. */
const before = 24

/**
 * An attribute that tells the style sheet how far the highest part is from the left of the narrow drawing.
 *
 * @returns Nothing when the drawing fits a phone, or when its type reads from its left edge.
 */
export function startStyle(view: Diagram): string {
  const { compact } = view.layouts
  const { x, width } = windowFor(view, compact)
  if (view.type || width <= phoneColumn) return ''
  const first = compact.boxes.reduce((highest, box) => (box.y < highest.y ? box : highest))
  return ` style="--relay-start:${Math.max(0, Math.round(first.x - x - before))}px"`
}
