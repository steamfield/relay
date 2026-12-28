/** Prints flat color out of register, and the grounds of the groups. */
import { heading } from '../contract.js'
import type { Diagram, Geometry } from '../contract.js'
import { groupsAround } from '../groups.js'
import { ground } from '../color/jobs.js'
import { escape, text } from './text.js'
import { defaultLook } from './look.js'
import { fill, own, type Color, type Plates } from './plates.js'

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
 * @param current - The words for a current group, empty if a state within it says where we are.
 */
export function enclosures(
  view: Diagram,
  layout: 'wide' | 'compact',
  p: Plates['ordinary'],
  look = defaultLook,
  current?: (area: Geometry['groups'][number]) => string | undefined,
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
    const word = current?.(g)
    const now = word !== undefined
    const paint = group.paint
    const frame = look.print.draw({
      tag: 'rect', box: g, size: 'area', by: slip, current: now,
      geometry: `x="${g.x}" y="${g.y}" width="${g.w}" height="${g.h}" rx="${look.corner.area}"`,
      color: group.parent && !paint?.fill ? undefined : own(paint?.fill, p[ground(group, view)]),
      authored: !!paint?.fill,
      line: {
        color: now ? p.action : own(paint?.line, p.border),
        weight: now ? look.line.current : look.line.area,
      },
    }, look.ground)
    const [weight, size] = group.region ? [400, 13] : [650, nested ? 14 : 13]
    return (
      `<g data-group="${escape(g.id)}">${frame}` +
      text(heading(group), g.headingX, g.headingY, own(group.paint?.text, p.heading), weight, size) +
      (word ?? '') +
      '</g>'
    )
  }).join('')
}
