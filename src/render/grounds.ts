/** Prints flat color out of register: the color a part earns from its job, and the grounds of the groups. */
import { heading } from '../contract.js'
import type { Diagram, Geometry, Group, Part, View } from '../contract.js'
import { groupsAround, partsWithin } from '../groups.js'
import { escape, text } from './ink.js'
import { fill, own, stroke, type Color, type Plates } from './plates.js'

export type Job = 'store' | 'gateway' | 'later'

/** The color a part earns from its shape or authored kind. Names are never used to guess. */
export function job(n: Part): Job | undefined {
  if (n.shape === 'note') return undefined
  if (n.kind === 'gateway') return 'gateway'
  if (n.shape === 'pipe' || n.kind === 'queue' || n.kind === 'worker') return 'later'
  return n.shape === 'cylinder' ? 'store' : undefined
}

/** A group takes the pale version of the color most of its members carry. */
export function ground(group: Group, { nodes, groups }: View) {
  const members = partsWithin(groups, group.id)
  const jobs = nodes.filter((n) => members.includes(n.id) && n.shape !== 'note').map(job)
  const most = (kind: Job) => jobs.filter((j) => j === kind).length * 2 > jobs.length
  return most('later') ? 'laterGround' : most('store') ? 'storeGround' : 'workGround'
}

/** Print a flat color out of register with its outline. An edge leaves the face clear for state. */
export function offset(
  tag: string,
  geometry: string,
  by: number,
  color: Color,
  face: Color | undefined,
  line: string,
  edge = false,
) {
  const back = `<${tag} class="face" ${face ? fill(face) : 'fill="none"'} ${geometry}/>`
  const slab = `<${tag} class="slab" transform="translate(${by} ${by})" ${fill(color)} ${geometry}/>`
  return `<g class="shell">${edge ? slab + back : back + slab}<${tag} fill="none" ${line} ${geometry}/></g>`
}

/**
 * Draws the groups of a view, the outer ones first.
 *
 * @param current - The line of a group something is in, and what to add to its heading.
 */
export function enclosures(
  view: Diagram,
  layout: 'wide' | 'compact',
  p: Plates['ordinary'],
  current?: (area: Geometry['groups'][number]) => { line: string; word: string } | undefined,
) {
  const nested = view.type === 'state' || view.groups.some((group) => group.parent)
  const areas = view.layouts[layout].groups
  const groups = new Map(view.groups.map((g) => [g.id, g]))
  const level = (id: string) => groupsAround(view.groups, id).length
  const slip = nested && layout === 'compact' ? 6 : 9
  // A link can put a group inside one whose header comes later. Paint all grounds before inner outlines.
  const ordered = nested ? areas.toSorted((a, b) => level(a.id) - level(b.id)) : areas
  return ordered.map((g) => {
    const group = groups.get(g.id)!
    const shape = `x="${g.x}" y="${g.y}" width="${g.w}" height="${g.h}" rx="7"`
    const now = current?.(g)
    const line = now?.line ?? stroke(own(group.paint?.line, p.border))
    const frame = group.parent && !group.paint?.fill
      ? `<rect fill="none" ${line} ${shape}/>`
      : offset('rect', shape, slip, own(group.paint?.fill, p[ground(group, view)]), undefined, line)
    const [weight, size] = group.region ? [400, 13] : [650, nested ? 14 : 13]
    return (
      `<g data-group="${escape(g.id)}">${frame}` +
      text(heading(group), g.headingX, g.headingY, own(group.paint?.text, p.heading), weight, size) +
      (now?.word ?? '') +
      '</g>'
    )
  }).join('')
}
