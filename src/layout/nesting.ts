/** Answers what the layouts ask about groups in groups and about links that end on a group. */
import { heading } from '../contract.js'
import type { Edge, Group, View } from '../contract.js'
import { groupsAround } from '../groups.js'
import { nowRoom, textWidth } from './measure.mjs'

/** Room between a group's outline and what is in it, and the size and place of its heading. */
export interface GroupStyle {
  /** On the left, on the right and at the bottom. */
  side: number
  /** At the top, with the heading. */
  top: number
  /** From the group's corner to the start of the heading's baseline. */
  headingX: number
  headingY: number
  /** How large the heading is drawn. */
  size: number
  /** From the top of the group down to where a link no longer comes near the heading. */
  band: number
  /** Composite states that can say “Now” beside their heading. */
  now?: Set<string>
}

const wide: GroupStyle = { side: 24, top: 40, headingX: 12, headingY: 21, size: 14, band: 34 }
/** Levels are closer together on a phone. */
const phone: GroupStyle = { ...wide, side: 8, top: 32 }
/** Flowcharts without groups in groups keep the smaller heading they always had. */
const flat = { headingY: 19, size: 13, band: 28 }

const isNested = ({ groups }: View) => groups.some((group) => group.parent !== undefined)

/** Tells whether a view has groups in groups, a group with its own direction, or a link that ends on a group. */
export function usesGroupTree(view: View): boolean {
  const ids = new Set(view.groups.map(({ id }) => id))
  const turned = view.groups.some((group) => group.direction !== undefined)
  return isNested(view) || turned || view.edges.some(({ from, to }) => ids.has(from) || ids.has(to))
}

/** The room and the heading that every group of a view gets, by whether it's drawn for a phone. */
export function groupStyle(view: View, narrow: boolean): GroupStyle {
  const style = narrow ? phone : wide
  if (view.type !== 'state') return { ...style, ...(!isNested(view) && flat) }
  if (!view.story) return { ...style }
  const starts = new Set(view.nodes.filter(({ mark }) => mark === 'start').map(({ group }) => group))
  for (const { id, region, parent } of view.groups) if (region && parent && starts.has(id)) starts.add(parent)
  const now = view.groups.filter(({ id, region }) => !region && !starts.has(id))
  return { ...style, now: new Set(now.map(({ id }) => id)) }
}

/** How wide a group's heading is, including any room for “Now”. */
export function headingWidth(group: Group, { size, now }: GroupStyle): number {
  return Math.ceil((textWidth(heading(group)) * size) / 13) + (now?.has(group.id) ? nowRoom : 0)
}

/** The group a link goes to or from while its other end is inside that group. Most links have none. */
export function ownGroup(groups: Group[], { from, to }: Pick<Edge, 'from' | 'to'>): string | undefined {
  if (groupsAround(groups, from).includes(to)) return to
  if (groupsAround(groups, to).includes(from)) return from
}

/** The IDs of the links between a group and something inside it. */
export function ownGroupLinks({ groups, edges }: View): Set<string> {
  return new Set(edges.filter((edge) => ownGroup(groups, edge) !== undefined).map(({ id }) => id))
}
