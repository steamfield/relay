import type { Diagram, Step, Transfer } from '../../contract.js'
import { sample } from '../../story/sample.js'

/** A broadcast has one action, while each subsequent delivery remains inspectable. */
export function deliveries(
  view: Diagram,
  names: Map<string, string>,
  step: Step,
  inspect: (t: number) => void,
  signal: AbortSignal,
) {
  return step.timed.flatMap(({ depart, arrive, transfers }) => {
    const batches = new Map<string, Transfer[]>()
    for (const transfer of transfers) {
      const key = JSON.stringify([transfer.from, transfer.label, transfer.tone])
      const batch = batches.get(key) ?? []
      batch.push(transfer)
      batches.set(key, batch)
    }
    const before = sample(view, depart).facts
    const after = sample(view, arrive).facts
    return [...batches.values()].map((batch) => {
      const { from, to, label, tone } = batch[0]
      const button = document.createElement('button')
      button.type = 'button'
      button.title = 'Inspect delivery at ' + (arrive / 1000).toFixed(2) + ' s'
      button.addEventListener('click', () => inspect(arrive), { signal })
      const route = document.createElement('span')
      route.textContent =
        names.get(from) + ' → ' + batch.map((t) => names.get(t.to)).join(', ') + (label ? ' · ' + label : '')
      const status = document.createElement('span')
      button.append(route, status)
      const changed = batch.length === 1 && [to, from].find((id) => before[id]?.state !== after[id]?.state)
      function update(t: number) {
        button.hidden = t < depart
        const pending = t < arrive
        const facts = pending ? before : after
        const verb = pending ? 'In transit' : tone === 'blocked' ? 'Blocked' : 'Delivered'
        status.textContent = verb + (changed ? ' · ' + names.get(changed) + ' ' + facts[changed].state : '')
      }
      return { button, update }
    })
  })
}
