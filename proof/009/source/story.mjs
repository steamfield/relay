/** Reduce validated actions to independent checkpoints and atomic arrivals. */
import { applyWrites } from '../../../experiments/004/sample.mjs'

/** Decode a quoted scanner argument after validation. */
export const quoted = (raw) => (raw === undefined ? '' : JSON.parse(raw).trim())

function delivery(phase, depart) {
  const transfers = Array.from(
    phase.sends,
    ([
      key,
      {
        args: [from, , to, label, tone = ''],
      },
    ]) => ({ from, to, key, reverse: key !== from + '>' + to, label: quoted(label), tone, length: 1 }),
  )
  const writes = Array.from(
    phase.states,
    ([
      id,
      {
        args: [, state, detail],
      },
    ]) => [id, 'state', state, quoted(detail)],
  )
  for (const [
    id,
    {
      args: [, owner],
    },
  ] of phase.owners) {
    writes.push([id, 'owner', owner === '-' ? null : owner])
  }
  return { depart, arrive: depart + (transfers.length ? 700 : 0), transfers, writes }
}

/** Build a seekable millisecond timeline from scanner phases. Static graphs have none. */
export function timeline({ nodes, steps, metadata }) {
  if (!steps.length) return null
  const facts = Object.fromEntries(nodes.map(({ id }) => [id, { state: 'idle', detail: '', owner: null }]))
  const poster = metadata.find((action) => action.name === 'poster')?.args[0] ?? steps[0].id
  let total = 0
  const story = steps.map(({ id, caption, duration, phases }) => {
    const start = total
    const checkpoint = { ...facts }
    let settle = start
    const timed = phases.map((phase) => {
      const arrival = delivery(phase, settle)
      applyWrites(facts, arrival.writes)
      settle = arrival.arrive
      return arrival
    })
    const end = start + (duration ?? Math.max(3200, settle - start + 1500))
    total = end
    return { id, caption, start, end, settle, checkpoint, timed }
  })
  return { total, poster: story.find((step) => step.id === poster).settle, steps: story }
}
