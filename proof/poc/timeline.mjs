/** Lower validated scanner phases to the write-based playback format. */
import {applyWrites} from '../../experiments/004/sample.mjs'

const flightMs = 700
const defaultStepMs = 3200
const readingMs = 1500

/** Decode a scanner-validated quoted argument, preserving internal whitespace. */
export function quoted(raw) {
  return raw === undefined ? '' : JSON.parse(raw).trim()
}

function transfer({args: [from, , to, label, tone = '']}, links) {
  const reverse = !links.has(from + '>' + to)
  const key = reverse ? to + '>' + from : from + '>' + to
  return {from, to, key, reverse, label: quoted(label), tone, length: 1}
}

function timePhase({sends, states}, depart, links) {
  const arrive = depart + (sends.size ? flightMs : 0)
  const transfers = Array.from(sends.values(), send => transfer(send, links))
  const writes = Array.from(states.values(), ({args: [id, state, detail]}) =>
    [id, 'state', state, quoted(detail)])
  return {depart, arrive, transfers, writes}
}

/**
 * Compile independent step checkpoints for seeking, with unit-length routes.
 * @returns A story in milliseconds, or null for a static diagram.
 */
export function timeline({nodes, edges, steps, metadata}) {
  if (!steps.length) return null
  const links = new Set(edges.map(edge => edge.from + '>' + edge.to))
  const facts = Object.fromEntries(nodes.map(({id}) => [id, {state: 'idle', detail: ''}]))
  const posterId = metadata.find(item => item.name === 'poster')?.args[0] ?? steps[0].id
  let total = 0
  const story = steps.map(({id, caption, duration, phases}) => {
    const start = total
    const checkpoint = {...facts}
    let settle = start
    const timed = phases.map(phase => {
      const delivery = timePhase(phase, settle, links)
      applyWrites(facts, delivery.writes)
      settle = delivery.arrive
      return delivery
    })
    const end = start + (duration ?? Math.max(defaultStepMs, settle - start + readingMs))
    total = end
    return {id, caption, start, end, settle, checkpoint, timed}
  })
  const poster = story.find(step => step.id === posterId).settle
  return {total, poster, steps: story}
}
