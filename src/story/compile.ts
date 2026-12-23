/** Lower scanner actions into independent step checkpoints and atomic phase writes. */
import { linkId } from '../links.js'
import { apply } from './writes.js'
import {
  freeze,
  type Span,
  type State,
  type Story,
  type Facts,
  type Phase,
  type Transfer,
  type Write,
} from '../contract.js'

interface Action {
  name: string
  args: string[]
  range: Span
  argumentRanges: Span[]
}
interface Commands {
  sends: Map<string, Action>
  states: Map<string, Action>
  owners: Map<string, Action>
}
interface Input {
  nodes: { id: string }[]
  edges: { id?: string; from: string; to: string }[]
  metadata: Action[]
  steps: { id: string; caption: string; duration: number | null; phases: Commands[]; range: Span }[]
}

/** Decode a validated string token after scanning. */
export function quoted(raw?: string): string {
  return raw === undefined ? '' : JSON.parse(raw).trim()
}

function reject(code: string, range: Span, message: string, repair: string, related?: Span): never {
  throw Object.assign(new Error(message), { diagnostic: { code, range, message, repair, related } })
}

function ownerWrite(
  resource: string,
  action: Action,
  facts: Facts,
  transfers: Map<string, Action>,
  prior: Map<string, Span>,
): Write {
  const holder = action.args[1]
  const free = facts[resource].owner === null
  if (holder === resource || (holder === '-' ? free : !free)) {
    reject(
      'E_CONFLICT',
      action.argumentRanges[1],
      'Invalid hold transition.',
      'Acquire a free resource or release an existing hold.',
      prior.get(resource),
    )
  }
  for (const send of transfers.values()) {
    const [from, , to, , tone] = send.args
    if (from === holder && to === resource && tone === 'blocked')
      reject(
        'E_CONFLICT',
        action.range,
        'A blocked send cannot grant ownership.',
        'Remove the grant or put a successful acquisition in a later phase.',
        send.range,
      )
  }
  prior.set(resource, action.range)
  return [resource, 'owner', holder === '-' ? null : holder]
}

function phaseAt(
  input: Commands,
  depart: number,
  facts: Facts,
  prior: Map<string, Span>,
  links: Map<string, Input['edges'][number]>,
): Phase {
  const transfers = Array.from(
    input.sends,
    ([
      key,
      {
        args: [from, , to, label, tone = ''],
      },
    ]) => ({
      from,
      to,
      key,
      reverse: links.get(key)!.from !== from,
      label: quoted(label),
      tone: tone as Transfer['tone'],
      length: 1 as const,
    }),
  )
  const writes: Write[] = Array.from(
    input.states,
    ([
      id,
      {
        args: [, state, detail],
      },
    ]) => [id, 'state', state as State, quoted(detail)],
  )
  for (const [id, command] of input.owners) writes.push(ownerWrite(id, command, facts, input.sends, prior))
  return { depart, arrive: depart + (transfers.length ? 700 : 0), transfers, writes }
}

/**
 * Build an immutable timeline, keeping initial time independent of the poster.
 * @throws A positioned diagnostic for inconsistent ownership or timing.
 */
export function timeline({ nodes, edges, steps, metadata }: Input): Story | null {
  if (!steps.length) return null
  const facts: Facts = Object.fromEntries(
    nodes.map(({ id }) => [id, { state: 'idle', detail: '', owner: null }]),
  )
  const links = new Map(edges.map((edge) => [edge.id ?? linkId(edge.from, edge.to), edge]))
  const prior = new Map<string, Span>()
  const poster = metadata.find((action) => action.name === 'poster')?.args[0] ?? steps[0].id
  let total = 0
  const records = steps.map(({ id, caption, duration, phases, range }) => {
    const start = total,
      checkpoint = { ...facts }
    let settleAt = start
    const timed = phases.map((phase) => {
      const record = phaseAt(phase, settleAt, facts, prior, links)
      apply(facts, record.writes)
      settleAt = record.arrive
      return record
    })
    const travel = settleAt - start
    if (duration != null && duration < travel + 800)
      reject(
        'E_SYNTAX',
        range,
        'Duration leaves too little reading time.',
        'Use at least ' + (travel + 800) + 'ms.',
      )
    total += duration ?? Math.max(3200, travel + 1500)
    return { id, caption, start, settleAt, end: total, checkpoint, timed }
  })
  return freeze({ total, poster: records.find((step) => step.id === poster)!.settleAt, steps: records })
}
