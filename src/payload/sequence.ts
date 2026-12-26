/** Checks the items of a published sequence, and that they agree with its parts, messages and drawings. */
import { direction } from '../contract.js'
import type { Branch, Diagram, Sequence, SequenceItem, View } from '../contract.js'
import { byType, check, id, lines, list, oneOf, optional, record, same, text, unique, type Rule } from './check.js'
import { pathThrough } from '../story/rounds.js'
import { sequenceLimits } from '../limits.js'
import { address } from './scene.js'
import { shade } from './palette.js'
import { checkSequenceGeometry } from './sequence-geometry.js'

/** Blocks and grounds around one item. Blocks have a lower limit of their own. */
const deepest = 8
const deepestBlock = 4
/** Items and branches in one sequence. Without it, a list that holds itself several times takes forever to read. */
const mostItems = 1000

const flag = oneOf(true, false)
const note = record({
  type: oneOf('note'),
  key: id,
  parts: list(id, 2, 1),
  side: oneOf('left', 'right', 'over'),
  text: lines(200),
})
const leaves = {
  message: record({
    type: oneOf('message'),
    key: id,
    number: optional(text(24)),
    central: optional(oneOf('from', 'to', 'both')),
  }),
  note: ((raw, at) => {
    const read = note(raw, at)
    check(read.side === 'over' || read.parts.length === 1, at + '.parts')
    return read
  }) satisfies Rule<SequenceItem>,
  busy: record({ type: oneOf('busy'), key: id, part: id, on: flag }),
  create: record({ type: oneOf('create'), key: id, part: id }),
  end: record({ type: oneOf('end'), key: id, part: id }),
  state: record({
    type: oneOf('state'),
    key: id,
    part: id,
    state: oneOf('idle', 'running', 'waiting', 'done', 'failed'),
    detail: text(40, true),
  }),
}

/** Counts each value against what is left for the whole sequence before reading it. */
function counted<T>(rule: Rule<T>, budget: { left: number }): Rule<T> {
  return (raw, at) => {
    check(budget.left-- > 0, at, 'Too many items.')
    return rule(raw, at)
  }
}

/** Reads one list of items. The depth is checked first, so a deep or cyclic value stops here. */
function itemsAt(depth: number, blocks: number, budget: { left: number }): Rule<SequenceItem[]> {
  return (raw, at) => {
    check(depth <= deepest && blocks <= deepestBlock, at, 'Nested too deep.')
    const branch: Rule<Branch> = record({
      key: id,
      text: lines(200, true),
      taken: optional(flag),
      items: itemsAt(depth + 1, blocks + 1, budget),
    })
    const item = byType<SequenceItem>({
      ...leaves,
      ground: record({
        type: oneOf('ground'),
        key: id,
        color: optional(shade),
        items: itemsAt(depth + 1, blocks, budget),
      }),
      block: record({
        type: oneOf('block'),
        key: id,
        kind: oneOf('alt', 'opt', 'loop', 'par', 'critical', 'break'),
        branches: list(counted(branch, budget), 60, 1),
      }),
    })
    return list(counted(item, budget), mostItems)(raw, at)
  }
}

const links = list(record({ part: id, label: text(80), href: address }), 60, 1)

/** Checks the items of a sequence by themselves. It limits their depth before it goes into any. */
export const sequenceRule: Rule<Sequence> = (raw, at) =>
  record({ items: itemsAt(0, 0, { left: mostItems }), links: optional(links) })(raw, at)

/** What the items of a sequence ask a drawing for, by key, with every level taken apart. */
export interface Inventory {
  keys: string[]
  messages: string[]
  /** Each mention of a participant. */
  parts: string[]
  /** The text of each note. */
  notes: Map<string, string>
  /** `level` counts the blocks around a branch's own. */
  branches: Map<string, { text: string; level: number }>
  grounds: string[]
  /** The participant of each bar, by the item that opens it. `level` counts its bars that are still open there. */
  bars: Map<string, { part: string; level: number }>
  states: string[]
  /** The message that creates each participant. It is the next one after the item. */
  created: Map<string, string | undefined>
  ended: Set<string>
}

/** Follows what is open while the items are read in order. */
interface Progress {
  /** How many bars each participant has open. */
  open: Map<string, number>
  /** Participants whose message is still to come. */
  awaited: string[]
  playing: boolean
}

function checkBranches({ branches, kind }: Extract<SequenceItem, { type: 'block' }>, playing: boolean) {
  const at = '$.sequence.items'
  check(branches.every((b) => (b.taken !== undefined) === playing), at)
  if (!playing) return
  const count = branches.filter((b) => b.taken).length
  if (kind === 'alt') check(count === 1, at)
  else if (kind === 'critical') check(branches[0].taken && count <= 2, at)
  else if (kind === 'par') check(count === branches.length && count <= 6, at)
  else check(branches.length === 1 && (kind === 'break' || count === 1), at)
}

/** Replays the choices independently of the timeline. A skipped message or label must never play. */
function checkPath(items: SequenceItem[], story: NonNullable<View['story']>, edges: Map<string, View['edges'][number]>) {
  const { events } = pathThrough(items)
  const at = '$.story.steps'
  if (story.whole) check(story.poster === story.steps[0].settleAt, '$.story.poster')
  let cursor = 0
  for (const [i, step] of story.steps.entries()) {
    const rounds = step.timed.filter((phase) => phase.transfers.length)
    if (story.automatic) {
      check(step.id === 'message-' + (i + 1) && step.end - step.start === 1800, at)
      check(rounds.length === 1 && (!i || step.timed.length === 1), at)
    } else {
      check(!/^message-\d+$/.test(step.id), at)
      text(sequenceLimits.story.caption)(step.caption, at + '[' + i + '].caption')
    }
    check(rounds.length < sequenceLimits.story.phases, at)
    for (const { transfers, states = [], writes } of step.timed) {
      if (transfers.length) {
        const round = events[cursor++]
        check(round?.type === 'round' && round.keys.length === transfers.length, at)
        for (const [j, t] of transfers.entries())
          check(t.key === round.keys[j] && t.from === direction(edges.get(t.key)!).from && !t.label && !t.tone, at)
      }
      check(states.length === writes.length, at)
      for (const [j, key] of states.entries()) {
        const label = events[cursor++]
        const [id, field, state, detail] = writes[j]
        check(label?.type === 'state' && label.key === key && field === 'state', at)
        check(label.part === id && label.state === state && label.detail === detail, at)
      }
    }
  }
  check(cursor === events.length, at)
}

function collect(items: SequenceItem[], level: number, found: Inventory, progress: Progress) {
  const { open } = progress
  for (const item of items) {
    found.keys.push(item.key)
    if ('part' in item) found.parts.push(item.part)
    switch (item.type) {
      case 'message':
        found.messages.push(item.key)
        for (const part of progress.awaited.splice(0)) found.created.set(part, item.key)
        break
      case 'note':
        found.parts.push(...item.parts)
        found.notes.set(item.key, item.text)
        break
      case 'busy': {
        const level = open.get(item.part) ?? 0
        if (item.on) found.bars.set(item.key, { part: item.part, level })
        open.set(item.part, Math.max(0, level + (item.on ? 1 : -1)))
        break
      }
      case 'create':
        found.created.set(item.part, undefined)
        progress.awaited.push(item.part)
        break
      case 'end':
        found.ended.add(item.part)
        break
      case 'state':
        found.states.push(item.key)
        break
      case 'ground':
        found.grounds.push(item.key)
        collect(item.items, level, found, progress)
        break
      case 'block':
        checkBranches(item, progress.playing)
        for (const { key, text, items } of item.branches) {
          found.keys.push(key)
          found.branches.set(key, { text, level })
          collect(items, level + 1, found, progress)
        }
    }
  }
}

/**
 * Checks that items, parts, messages and both layouts agree.
 *
 * @throws {Invalid} At the first thing that doesn't.
 */
export function checkSequence(view: View, layouts: Diagram['layouts']): void {
  const { items, links = [] } = view.sequence!
  const found: Inventory = {
    keys: [],
    messages: [],
    parts: links.map((link) => link.part),
    notes: new Map(),
    branches: new Map(),
    grounds: [],
    bars: new Map(),
    states: [],
    created: new Map(),
    ended: new Set(),
  }
  collect(items, 0, found, { open: new Map(), awaited: [], playing: !!view.story })
  if (view.story) checkPath(items, view.story, new Map(view.edges.map((edge) => [edge.id, edge])))
  const at = '$.sequence.items'
  unique(found.keys, at)
  same(found.messages, new Set(view.edges.map((edge) => edge.id)), at)
  check(
    found.messages.every((key, i) => key === view.edges[i].id),
    at,
    'Messages and links are in a different order.',
  )
  const parts = new Set(view.nodes.map((node) => node.id))
  check(
    found.parts.every((part) => parts.has(part)),
    '$.sequence',
    'Unknown participant.',
  )
  check(layouts.compact.sequence!.names, '$.layouts.compact', 'A phone’s names have no arrangement.')
  checkSequenceGeometry(layouts.wide, view, found, '$.layouts.wide')
  checkSequenceGeometry(layouts.compact, view, found, '$.layouts.compact')
}
