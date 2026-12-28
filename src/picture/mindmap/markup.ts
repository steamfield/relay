/** Writes a mindmap from its places. */
import type { Picture } from '../../contract.js'
import { element } from '../drawing/elements.js'
import { rounded } from '../drawing/path.js'
import { namedPlate, type PlateLook } from '../drawing/print.js'
import { rolesOf } from '../drawing/roles.js'
import type { Place } from './tree.js'

/** Prints links behind the plates, keeping descendants' words on face. */
export function markup(picture: Picture, places: Place[]) {
  const role = rolesOf(picture)
  const dark = !picture.own.some(({ name }) => name === 'git0' || name === 'gitBranchLabel0')
  const links = places.slice(1).map(({ link }) => element('path', {
    d: rounded(link, 8), fill: 'none', stroke: 'stroke', 'stroke-width': 1.5, print: 'link',
  }))
  const plates = places.map(({ topic, link, ...area }) => {
    const { depth, scale, lines, size, weight } = topic
    const look: PlateLook = depth > 1 ? 'edge' : !depth && dark ? 'dark' : 'filled'
    const fill = role(depth ? 'cScale' + scale : 'git0')
    const color = look === 'edge' ? 'ink' : look === 'dark' ? 'onPlate' :
      role(depth ? 'cScaleLabel' + scale : 'gitBranchLabel0')
    return namedPlate(area, lines, fill, look, { color, size, weight })
  })
  return links.join('') + plates.join('')
}
