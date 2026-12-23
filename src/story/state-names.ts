/** What to call the things in a state diagram, in its story and in its text version. */
import { oneLine, type View } from '../contract.js'
import { groupsAround, partsWithin } from '../groups.js'
import { arrivedText } from '../state-words.js'
import type { Whereabouts } from './states.js'

/** For the regions of a composite state. The limit on groups allows 15. */
export const ordinals = ('first second third fourth fifth sixth seventh eighth ninth tenth eleventh twelfth ' +
  'thirteenth fourteenth fifteenth').split(' ')

/**
 * Names every state, composite state and region, and tells two states with the same name apart. Marks and
 * notes have no name to say.
 */
export function stateNames(view: View): Map<string, string> {
  const named = [...view.nodes.filter((node) => !node.mark && !node.attached), ...view.groups.filter((g) => !g.region)]
  const labels = named.map(({ label }) => oneLine(label))
  const names = new Map(named.map(({ id }, i) => {
    const label = labels[i]
    if (labels.indexOf(label) === labels.lastIndexOf(label)) return [id, label]
    const around = groupsAround(view.groups, id).map((outer) => view.groups.find((group) => group.id === outer)!)
      .find((group) => !group.region)
    const place = around ? oneLine(around.label) + ', ' : ''
    return [id, `${label} (${place}${id})`]
  }))
  for (const { id, region, parent } of view.groups)
    if (region) names.set(id, `the ${ordinals[region.index - 1]} thing in ${names.get(parent!)}`)
  return names
}

/** Joins names the way a sentence does: "Charging, Packing and Sent". */
export const listed = (items: string[]) =>
  items.length > 1 ? items.slice(0, -1).join(', ') + ' and ' + items.at(-1) : items.join()

/**
 * Says where something is: "Now: On its way and Invoice due". It is empty between two states.
 * A composite state is only named when none of the states in it can be, and nothing is moving inside it.
 */
export function nowWords(view: View, { now, joins, moving = [] }: Omit<Whereabouts, 'taken'>): string {
  const names = stateNames(view)
  const current = view.nodes.filter(({ id }) => now.includes(id))
  const states = current.filter(({ mark }) => !mark).map(({ id }) => id)
  const ends = current.filter(({ mark }) => mark === 'end').map(({ id }) => id)
  const places = states.map((id) => names.get(id)!)
  const senders = view.edges.filter(({ id }) => moving.includes(id)).flatMap(({ from }) => partsWithin(view.groups, from))
  const told = new Set([...states, ...senders, ...joins.map(({ id }) => id)])
  for (const { id } of view.groups) {
    const parts = partsWithin(view.groups, id)
    const holdsAnother = view.groups.some((g) => now.includes(g.id) && groupsAround(view.groups, g.id).includes(id))
    if (!now.includes(id) || holdsAnother || parts.some((part) => told.has(part))) continue
    const regions = view.groups.filter((group) => group.region && group.parent === id).length || 1
    const finished = parts.filter((part) => ends.includes(part)).length === regions
    places.push(names.get(id)! + (finished ? ', finished' : ''))
  }
  if (places.length) return 'Now: ' + listed(places)
  if (joins.length) return 'Now: ' + joins.map(arrivedText).join(', ')
  return ends.length && !moving.length ? 'Now: finished' : ''
}
