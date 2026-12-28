/** Keeps room beside each join for every count its story could show. */
import type { Rect, View } from '../contract.js'
import { arrivedAt, beforeCount } from '../state-words.js'
import type { Area } from './measured.js'

/** The dot and “1 of 2 here” in the widest system font. Each further digit in both numbers takes up to 9.1 px. */
const single = 95
const pair = 19
const height = 16
const gap = 8

/** The widest count at each join, even when no step reaches it. */
export function countWidths(view: View): Map<string, number> {
  const widths = new Map<string, number>()
  if (view.type !== 'state' || !view.story) return widths
  for (const { id, mark } of view.nodes) {
    if (mark !== 'join') continue
    const incoming = view.edges.filter(({ to }) => to === id).length
    widths.set(id, single + (String(incoming).length - 1) * pair)
  }
  return widths
}

/** Where the engine leaves the space for the count. */
export const countSide = (across: boolean) => ({
  'elk.nodeLabels.placement': across ? 'OUTSIDE V_BOTTOM H_CENTER' : 'OUTSIDE H_RIGHT V_CENTER',
})

/** The engine centers a label under a standing bar, so allow on both sides for what reaches furthest. */
export function countLabel(width: number, across: boolean) {
  return across
    ? { text: 'count', width: 2 * (width - beforeCount), height: height + gap }
    : { text: 'count', width: width + gap, height }
}

/** The area each dot and count cover, from 12 px above the baseline to 4 below it. */
export function countAreas(view: View, boxes: Iterable<Rect>): Map<string, Area> {
  const widths = countWidths(view)
  const areas = new Map<string, Area>()
  for (const box of boxes) {
    const w = widths.get(box.id)
    if (!w) continue
    const { x, y } = arrivedAt(box)
    areas.set(box.id, { x, y: y - 12, w, h: height })
  }
  return areas
}
