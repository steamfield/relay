/** Places the heading of a group beside the links that pass it. */
import type { Group, Point } from '../contract.js'
import { LayoutError } from './error.js'
import { headingWidth, type GroupStyle } from './nesting.js'
import type { Area } from './own-group.js'

/** From the heading to a link beside it. */
const beside = 10

/** From the end of the heading to the corner of the group. */
export const headingEnd = 10

/** A group's outline with its heading in it. */
export interface TitledGroup extends Area {
  id: string
  headingX: number
  headingY: number
  headingWidth: number
}

/**
 * Starts a group's heading at the left, or after the links that leave it no room there.
 *
 * @throws {LayoutError} When no place in the group is wide enough.
 */
export function placeHeading(group: Group, outline: Area, links: Point[][], style: GroupStyle): TitledGroup {
  const width = headingWidth(group, style)
  const blocked = []
  for (const points of links) {
    for (const [i, b] of points.slice(1).entries()) {
      const a = points[i]
      if (Math.max(a.y, b.y) < outline.y - 2 || Math.min(a.y, b.y) > outline.y + style.band) continue
      blocked.push({ left: Math.min(a.x, b.x) - beside, right: Math.max(a.x, b.x) + beside })
    }
  }
  let x = outline.x + style.headingX
  for (const { left, right } of blocked.sort((a, b) => a.left - b.left)) {
    if (x + width > left && x < right) x = right
  }
  if (x + width > outline.x + outline.w - headingEnd) {
    throw new LayoutError(
      'A link would cross the ' + group.label + ' heading.',
      'Widen the diagram or shorten the group name.',
    )
  }
  return { ...outline, id: group.id, headingX: x, headingWidth: width, headingY: outline.y + style.headingY }
}

/** The space links and text keep out of. */
export function headingArea({ headingX, headingY, headingWidth }: TitledGroup): Area {
  return { x: headingX, y: headingY - 15, w: headingWidth, h: 19 }
}
