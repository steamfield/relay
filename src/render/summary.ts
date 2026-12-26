import type { Diagram, Facts } from '../contract.js'
import { names } from '../story/account.js'
import { escape } from './text.js'

/** Lead with the constraints a reader would otherwise have to find below the fold. */
export function summary(view: Diagram, facts: Facts) {
  const labels = names(view)
  const holds = new Map<string, string[]>(),
    waiting = new Map<string, string[]>()
  function append(map: Map<string, string[]>, key: string, label: string) {
    const group = map.get(key) ?? []
    group.push(label)
    map.set(key, group)
  }
  for (const n of view.nodes) {
    const { owner, state } = facts[n.id]
    const label = labels.get(n.id)!
    if (owner) append(holds, owner, label + (state === 'done' ? ' (done)' : ''))
    if (state === 'waiting') append(waiting, view.groups.find((g) => g.id === n.group)?.label ?? '', label)
  }
  const notes = [...holds].map(([owner, items]) => labels.get(owner) + ' holds ' + items.join(', '))
  for (const [group, items] of waiting)
    notes.push((group ? group + ' · ' : '') + 'Waiting — ' + items.join(', '))
  return notes.map((line) => `<div>${escape(line)}</div>`).join('')
}
