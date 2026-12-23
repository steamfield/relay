/** Verify entry checkpoints against the complete sequence of preceding timed changes. */
import { account } from '../story/account.js'
import { partsWithin } from '../groups.js'
import { linkBetween } from '../links.js'
import type { Diagram, Edge, Fact, Part, Phase, View, Write } from '../contract.js'
import {
  check,
  id,
  list,
  nullable,
  number,
  oneOf,
  optional,
  record,
  same,
  table,
  text,
  unique,
  type Rule,
} from './check.js'
import { mostWrites, type Limits } from './limits.js'
import { flag } from './views.js'

const state = oneOf('idle', 'running', 'waiting', 'done', 'failed')
const detail = text(40, true)
const owner = nullable(id)
const field = list(nullable(text(32768, true)), 4, 3)
const write: Rule<Write> = (input, at) => {
  const [node, type, value, extra] = field(input, at)
  if (type === 'state') return [id(node, at), type, state(value, at), detail(extra, at)]
  check(type === 'owner' && extra === undefined, at)
  return [id(node, at), type, owner(value, at)]
}
const transfer = record({
  from: id,
  to: id,
  key: text(32768),
  reverse: flag,
  label: text(40, true),
  tone: oneOf('', 'attention', 'blocked'),
  length: oneOf(1),
})
const mark = optional(oneOf(true))

/** The story of a view, with the neighborhoods and the text version made from it. */
export function storyFields({ parts, links, story: most }: Limits, type?: View['type']) {
  const ms = number(0, most.length)
  const caption = text(most.madeCaption)
  const rounds = type === 'sequence' ? most.phases - 1 : most.phases
  const phase = record({
    depart: ms,
    arrive: ms,
    transfers: list(transfer, most.sends),
    writes: list(write, mostWrites),
    ...(type === 'sequence' && { states: optional(list(id, mostWrites, 1)) }),
  })
  const step = record({
    id,
    caption,
    start: ms,
    settleAt: ms,
    end: ms,
    checkpoint: table(record({ state, detail, owner }), most.checkpoint),
    timed: list(phase, most.phases, 1),
  })
  const marks = type === 'sequence' && { automatic: mark, whole: mark }
  return {
    // Static views carry no timeline.
    story: nullable(record({ ...marks, total: ms, poster: ms, steps: list(step, most.steps, 1) })),
    // Neighborhoods share one prepared geometry and reference local targets.
    focus: list(
      record({ nodes: list(id, parts, 1), routes: list(text(32768), links), steps: list(id, most.steps, 1) }),
      most.steps,
    ),
    transcript: list(
      record({
        id,
        caption,
        events: list(text(65536), rounds * (most.sends + mostWrites)),
        outcome: text(65536, true),
      }),
      most.steps,
    ),
  }
}

function checkFocus(view: Diagram, routes: Map<string, Edge>, parts: Map<string, Part>) {
  const result = new Map<string, Diagram['focus'][number]>()
  for (const group of view.focus) {
    const nodes = unique(group.nodes, '$.focus.nodes')
    unique(group.routes, '$.focus.routes')
    check(
      group.nodes.every((id) => parts.has(id)),
      '$.focus.nodes',
    )
    // A group is in focus when every part in it is.
    const covers = (end: string) => partsWithin(view.groups, end).every((id) => nodes.has(id))
    for (const key of group.routes) {
      const link = routes.get(key)
      check(link && covers(link.from) && covers(link.to), '$.focus.routes')
    }
    for (const id of group.steps) {
      check(!result.has(id), '$.focus.steps')
      result.set(id, group)
    }
  }
  same(view.story?.steps.map((s) => s.id) ?? [], new Set(result.keys()), '$.focus.steps')
  return result
}

function holding(
  area: Diagram['focus'][number],
  edges: Edge[],
  resource: string,
  caller: string,
  at: string,
) {
  const link = linkBetween(edges, caller, resource)
  check(link && area.routes.includes(link.id), at, 'Ownership route is missing from focus.')
}

function checkTransfers(phase: Phase, routes: Map<string, Edge>, area: Diagram['focus'][number], at: string) {
  unique(
    phase.transfers.map((t) => t.key),
    at,
  )
  for (const t of phase.transfers) {
    const link = routes.get(t.key)
    check(
      link &&
        t.reverse === (link.from !== t.from) &&
        link.from === (t.reverse ? t.to : t.from) &&
        link.to === (t.reverse ? t.from : t.to) &&
        area.routes.includes(t.key),
      at,
      'Transfer does not match its route.',
    )
    check(!t.tone || t.label, at)
  }
}

function apply(
  phase: Phase,
  facts: Map<string, Fact>,
  parts: Map<string, Part>,
  area: Diagram['focus'][number],
  { edges, sequence }: Diagram,
  at: string,
) {
  unique(
    phase.writes.map(([id, field]) => id + '.' + field),
    at,
  )
  for (const [id, field, next, detail] of phase.writes) {
    const part = parts.get(id),
      previous = facts.get(id)
    check(part && previous && area.nodes.includes(id), at, 'Missing write target.')
    if (field === 'state') {
      // A sequence writes the reason on the participant's line, so its name has no room prepared for one.
      check(part.status && (!detail || sequence || part.details.includes(detail)), at, 'Unprepared state.')
      facts.set(id, { ...previous, state: next, detail })
    } else {
      check(
        next === null ? previous.owner !== null : previous.owner === null && part.owners.includes(next),
        at,
        'Invalid ownership transition.',
      )
      check(
        !phase.transfers.some((t) => t.from === next && t.to === id && t.tone === 'blocked'),
        at,
        'A refusal cannot confer ownership.',
      )
      if (next) holding(area, edges, id, next, at)
      facts.set(id, { ...previous, owner: next })
    }
  }
}

/**
 * Checks a story against what its own steps say.
 *
 * @param tell - How the type of this diagram writes its transcript.
 * @throws Invalid if a seek would observe different state from forward playback.
 */
export function checkStory(
  view: Diagram,
  parts: Map<string, Part>,
  tell: (view: Diagram) => Pick<Diagram, 'transcript'> = account,
) {
  const routes = new Map(view.edges.map((edge) => [edge.id, edge]))
  const areas = checkFocus(view, routes, parts)
  const steps = view.story?.steps ?? []
  check(steps.length === view.transcript.length, '$.transcript')
  if (!view.story) return
  const facts = new Map<string, Fact>(
    view.nodes.map((n) => [n.id, { state: 'idle', detail: '', owner: null }]),
  )
  let cursor = 0
  for (const [i, step] of steps.entries()) {
    const at = '$.story.steps[' + i + ']'
    const area = areas.get(step.id)!
    const line = view.transcript[i]
    check(
      line.id === step.id &&
        line.caption === step.caption &&
        line.events.length === step.timed.reduce((n, p) => n + p.transfers.length + p.writes.length, 0),
      '$.transcript',
    )
    same(Object.keys(step.checkpoint), new Set(parts.keys()), at + '.checkpoint')
    for (const [id, fact] of facts) {
      if (fact.owner) holding(area, view.edges, id, fact.owner, '$.focus.routes')
      if (fact.state === 'running' || fact.state === 'waiting')
        check(area.nodes.includes(id), '$.focus.nodes')
      const entry = step.checkpoint[id]
      check(
        fact.state === entry.state && fact.detail === entry.detail && fact.owner === entry.owner,
        at + '.checkpoint',
        'Checkpoint disagrees with preceding writes.',
      )
    }
    check(step.start === cursor && step.end - cursor >= 1500 && step.end - cursor <= 15000, at)
    for (const [j, phase] of step.timed.entries()) {
      const here = at + '.timed[' + j + ']'
      const initial = view.sequence && j === 0 && phase.writes.length > 0
      check(phase.depart === cursor && (step.timed.length === 1 || phase.transfers.length || initial), here)
      cursor += phase.transfers.length ? 700 : 0
      check(phase.arrive === cursor, here + '.arrive')
      checkTransfers(phase, routes, area, here + '.transfers')
      apply(phase, facts, parts, area, view, here + '.writes')
    }
    check(step.settleAt === cursor && step.end - cursor >= 800, at + '.settleAt')
    cursor = step.end
  }
  const expected = tell(view).transcript
  for (const [i, entry] of expected.entries()) {
    const actual = view.transcript[i]
    check(
      actual.outcome === entry.outcome && entry.events.every((event, j) => event === actual.events[j]),
      '$.transcript[' + i + ']',
      'Transcript disagrees with the settled story.',
    )
  }
  check(view.story.total === cursor, '$.story.total')
  check(
    steps.some((step) => step.settleAt === view.story?.poster),
    '$.story.poster',
  )
}
