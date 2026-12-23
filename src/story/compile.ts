/** Lower scanner actions into independent step checkpoints and atomic phase writes. */
import { apply } from './writes.js'
import {
  freeze,
  type Span,
  type State,
  type Story,
  type Sequence,
  type Facts,
  type Phase,
  type Transfer,
  type Write,
} from '../contract.js'

/** A command with its original token positions. */
export interface Action {
  name: string
  args: string[]
  range: Span
  argumentRanges: Span[]
}
/** Actions that take effect together. */
export interface Commands {
  labels?: string[]
  sends: Map<string, Action>
  states: Map<string, Action>
  owners: Map<string, Action>
}
/** A step before its start and arrival times are known. */
export interface Heading {
  id: string
  caption: string
  duration: number | null
  range: Span
}
interface Input {
  automatic?: boolean
  sequence?: Sequence
  nodes: { id: string }[]
  edges: { id: string; from: string; to: string }[]
  metadata: Action[]
  steps: (Heading & { phases: Commands[] })[]
}

/** Decode a validated string token after scanning. */
export function quoted(raw?: string): string {
  return raw === undefined ? '' : JSON.parse(raw).trim()
}

/**
 * Stops compilation at an invalid story command.
 * @throws A positioned diagnostic for the given problem.
 */
export function reject(code: string, range: Span, message: string, repair: string, related?: Span): never {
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
  const arrive = depart + (transfers.length ? 700 : 0)
  return { depart, arrive, transfers, writes, ...(input.labels && { states: input.labels }) }
}

/**
 * Build an immutable timeline, keeping initial time independent of the poster.
 * @throws A positioned diagnostic for inconsistent ownership or timing.
 */
export function timeline({ nodes, edges, steps, metadata, automatic, sequence }: Input): Story | null {
  if (!steps.length) return null
  const facts: Facts = Object.fromEntries(
    nodes.map(({ id }) => [id, { state: 'idle', detail: '', owner: null }]),
  )
  const links = new Map(edges.map((edge) => [edge.id, edge]))
  const prior = new Map<string, Span>()
  const selected = metadata.find((action) => action.name === 'poster')
  const poster = selected?.args[0] ?? steps[0].id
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
  return freeze({
    ...(automatic && { automatic: true as const }),
    ...(sequence && !selected && { whole: true as const }),
    total, poster: records.find((step) => step.id === poster)!.settleAt, steps: records,
  })
}
