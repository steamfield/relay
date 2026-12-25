/** Writes a mindmap from its places. */
import type { Picture } from '../../contract.js'
import { element, words } from '../drawing/elements.js'
import { rounded } from '../drawing/path.js'
import { plate, type PlateLook } from '../drawing/print.js'
import { rolesOf } from '../drawing/roles.js'
import type { Place } from './tree.js'

/** Prints links behind the plates, keeping descendants' words on face. */
export function markup(picture: Picture, places: Place[]) {
  const role = rolesOf(picture)
  const dark = !picture.own.some(({ name }) => name === 'git0' || name === 'gitBranchLabel0')
  const links = places.slice(1).map(({ link }) => element('path', {
    d: rounded(link, 8), fill: 'none', stroke: 'stroke', 'stroke-width': 1.5,
  }))
  const plates = places.map(({ topic, link, ...area }) => {
    const { depth, scale, lines, size, weight } = topic
    const look: PlateLook = depth > 1 ? 'edge' : !depth && dark ? 'dark' : 'filled'
    const fill = role(depth ? 'cScale' + scale : 'git0').fill
    const color = look === 'edge' ? 'ink' : look === 'dark' ? 'onPlate' :
      role(depth ? 'cScaleLabel' + scale : 'gitBranchLabel0').fill
    return plate(area, fill, look) + words(lines, area.x + area.width / 2, area.y + 21,
      { color, size, weight, anchor: 'middle' })
  })
  return links.join('') + plates.join('')
}
