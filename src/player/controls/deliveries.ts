/** Builds the list of deliveries a reader can inspect. */
import { playerFor } from '../playable.js'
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
  const message = playerFor(view).message
  return step.timed.flatMap(({ depart, arrive, transfers }) => {
    const batches = new Map<string, Transfer[]>()
    for (const transfer of transfers) {
      const key = message ? transfer.key : JSON.stringify([transfer.from, transfer.label, transfer.tone])
      const batch = batches.get(key) ?? []
      batch.push(transfer)
      batches.set(key, batch)
    }
    const before = sample(view, depart).facts
    const after = sample(view, arrive).facts
    return [...batches.values()].map((batch) => {
      const { from, to, tone } = batch[0]
      const { event, label, waiting } = message?.(view, batch[0], before) ?? { label: batch[0].label }
      const button = document.createElement('button')
      button.type = 'button'
      button.title = (event ? 'Show this move at ' : 'Inspect delivery at ') + (arrive / 1000).toFixed(2) + ' s'
      button.addEventListener('click', () => inspect(arrive), { signal })
      const route = document.createElement('span')
      route.textContent = event ??
        names.get(from) + ' → ' + batch.map((t) => names.get(t.to)).join(', ') + (label ? ' · ' + label : '')
      const status = document.createElement('span')
      button.append(route, status)
      const changed = batch.length === 1 && [to, from].find((id) => before[id]?.state !== after[id]?.state)
      const part = changed || waiting
      const describe = (verb: string, facts: typeof before) =>
        event ? '' : verb + (part ? ' · ' + names.get(part) + ' ' + facts[part].state : '')
      const transit = describe('In transit', before)
      const outcome = describe(tone === 'blocked' ? 'Blocked' : 'Delivered', after)
      function update(t: number) {
        button.style.visibility = t < depart ? 'hidden' : ''
        status.textContent = t < arrive ? transit : outcome
        button.dataset.reserve = t < arrive ? outcome : transit
      }
      return { button, update }
    })
  })
}
