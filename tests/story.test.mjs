import test from 'node:test'
import assert from 'node:assert/strict'
import { timeline } from '../dist/story/compile.js'
import { parse } from 'relay-diagrams/source'
import { frameAt, outcome } from 'relay-diagrams/story'
import { cases, document, value } from './fixtures.mjs'

function scale(count) {
  const ids = Array.from({ length: 24 }, (_, i) => 'n' + i)
  const rows = ['flowchart LR', ids.join(' --> '), '%%@relay 1']
  for (let i = 0; i < 160; i++) {
    const j = i % 23
    rows.push(
      i % 4 ? '%%@then' : '%%@step s' + i / 4 + ' "Round ' + i / 4 + '"',
      '%%@send n' + j + ' -> n' + (j + 1),
    )
    for (let k = 0; k < count; k++)
      rows.push(
        '%%@state n' +
          ((j + 1 + k) % 24) +
          ' ' +
          ((i + k) % 3 ? 'running' : 'waiting') +
          ' "Phase ' +
          i +
          ' part ' +
          k +
          '"',
      )
  }
  return rows.join('\n')
}

// Materialize state from zero, without reading the compiler's checkpoints or sampling prior frames.
function replay(view, at) {
  const facts = Object.fromEntries(view.nodes.map((n) => [n.id, { state: 'idle', detail: '', owner: null }]))
  const t = Math.min(Math.max(at, 0), view.story.total)
  let frame
  for (const step of view.story.steps) {
    if (step.start > t) break
    frame = { t, step: step.id, caption: step.caption, settled: true, facts, outcomes: [], flights: [] }
    for (const phase of step.timed) {
      if (phase.arrive > t) {
        frame.settled = false
        const progress = (t - phase.depart) / 700
        frame.flights = phase.transfers.map((x) => ({
          ...x,
          progress,
          routeOffset: x.reverse ? 1 - progress : progress,
        }))
        break
      }
      for (const [id, key, v, d] of phase.writes) {
        facts[id][key] = v
        if (key === 'state') facts[id].detail = d
      }
      frame.outcomes.push(...phase.transfers)
    }
  }
  return frame
}

for (const [id, source] of Object.entries({ ...cases, dense: scale(4), sparse: scale(1) })) {
  test(id + ' seeks give the same complete frame as replay from zero', () => {
    const view = value(parse(source))
    if (!view.story) {
      assert.deepEqual(value(outcome(view)), {
        t: 0,
        step: null,
        caption: '',
        settled: true,
        outcomes: [],
        flights: [],
        facts: Object.fromEntries(view.nodes.map((n) => [n.id, { state: 'idle', detail: '', owner: null }])),
      })
      return
    }
    const times = view.story.steps
      .flatMap((s) => [s.start, ...s.timed.map((p) => p.arrive), s.end])
      .flatMap((t) => [t - 1, t, t + 1])
      .sort((a, b) => ((a * 997) % 6521) - ((b * 997) % 6521))
    for (const t of times) assert.deepEqual(value(frameAt(view, t)), replay(view, t), 'seek ' + t)
    for (const step of view.story.steps)
      assert.deepEqual(value(outcome(view, step.id)), replay(view, step.settleAt))
  })
}

test('checkout arrival, reverse direction, inserted retry and unstarted time', () => {
  const view = value(parse(cases.checkout))
  const at = (t) => value(frameAt(view, t))
  assert.deepEqual(
    view.story.steps.map((s) => [s.start, s.settleAt, s.end]),
    [
      [0, 700, 3200],
      [3200, 3900, 6400],
      [6400, 7100, 9600],
    ],
  )
  assert.deepEqual(value(outcome(view)), at(3900))
  assert.equal(at(0).facts.api.state, 'idle')
  assert.equal(at(3899).facts.api.state, 'running')
  assert.deepEqual(at(3900).facts.api, { state: 'waiting', detail: 'Awaiting write', owner: null })
  assert.deepEqual(at(6400).flights, [
    {
      from: 'jobs',
      to: 'api',
      label: 'Saved',
      tone: '',
      key: 'api>jobs',
      reverse: true,
      length: 1,
      routeOffset: 1,
      progress: 0,
    },
  ])
  assert.deepEqual(at(7100).facts.jobs, { state: 'done', detail: '', owner: null })
  const retry = document('Language').match(/```text\n([\s\S]*?)```/)[1]
  const edited = value(parse(cases.checkout.replace('  %%@step saved', retry + '  %%@step saved')))
  assert.equal(edited.story.steps.at(-1).start, 10400)
  assert.equal(value(outcome(edited, 'retry')).facts.api.detail, 'Second attempt')
})

test('a held host can finish, release and reject a later caller', () => {
  const view = value(parse(cases.rr))
  assert.deepEqual(value(outcome(view)).facts.linux, {
    state: 'done',
    detail: 'test-web passed',
    owner: 'one',
  })
  assert.deepEqual(value(outcome(view, 'release')).facts.linux, { state: 'idle', detail: '', owner: null })
  const refused = value(frameAt(view, 14800))
  assert.deepEqual(
    [refused.outcomes[0].tone, refused.facts.mini.owner, refused.facts.three.state, refused.flights[0].to],
    ['blocked', 'two', 'waiting', 'linux'],
  )
  assert.equal(value(frameAt(view, 15500)).facts.linux.owner, 'three')
})

test('invalid requests leave prior results intact and a question waits for its second delivery', () => {
  const view = value(parse(cases.foreman))
  const first = value(frameAt(view, 11600))
  assert.deepEqual([first.facts.board.detail, first.facts.commands.state], ['Answer received', 'waiting'])
  assert.equal(value(frameAt(view, 12300)).facts.commands.state, 'running')
  for (const t of [Infinity, NaN, '700', undefined, null])
    assert.equal(frameAt(view, t).diagnostics[0].code, 'E_INPUT')
  assert.equal(outcome(view, 'missing').diagnostics[0].code, 'E_REFERENCE')
  assert.throws(() => {
    first.facts.board.detail = 'stale'
  }, TypeError)
  assert.deepEqual(first, value(frameAt(view, 11600)))
})

test('a named link starts each delivery at the sending end', () => {
  // The scanner cannot yet spell a named link, so supply the two resolved sends directly.
  const view = value(parse('flowchart LR\na --> b'))
  const edges = [{ ...view.edges[0], id: 'pay' }]
  const phases = [['a', 'b'], ['b', 'a']].map(([from, to]) => ({
    sends: new Map([['pay', { args: [from, '->', to] }]]),
    states: new Map(),
    owners: new Map(),
  }))
  const story = timeline({ ...view, edges, metadata: [], steps: [{ id: 'go', caption: 'Go', phases }] })
  const departures = [0, 700].map((time) => {
    const [flight] = value(frameAt({ ...view, edges, story }, time)).flights
    return [flight.key, flight.reverse, flight.routeOffset]
  })
  assert.deepEqual(departures, [['pay', false, 0], ['pay', true, 1]])
})
