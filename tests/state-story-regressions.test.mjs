/** Sends that cut across each other, and what authors and phones are told about them. */
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { renamePart } from '@steamfield/relay/author'
import { compileDocument } from '@steamfield/relay/markdown'
import { parse } from '@steamfield/relay/source'
import { stateAccount } from '../dist/story/state-account.js'
import { nowWords } from '../dist/story/state-names.js'
import { whereabouts } from '../dist/story/states.js'
import { value } from './fixtures.mjs'

const play = (graph, ...commands) =>
  ['stateDiagram-v2', graph, '%%@relay 1', '%%@step go "Go"', ...commands].join('\n')
const told = (body) => stateAccount(value(parse(body)))

/** The code, line and token of the only problem, and its repair. */
function problem(body) {
  const { ok, diagnostics } = parse(body)
  assert.equal(ok, false, body)
  const [{ code, range, repair }, ...more] = diagnostics
  assert.deepEqual(more, [])
  return { code, line: body.split('\n')[range.line - 1], at: body.slice(range.start, range.end), repair }
}

const active = [
  'state Active {', '[*] --> Packing', 'Packing --> Packed', '--', '[*] --> Due', 'Due --> Paid', '}',
  'Placed --> Active', 'Packing --> Cancelled', 'Due --> Refused',
].join('\n')
const enter = ['%%@send Placed -> Active', '%%@then']

for (const [name, first, second, at] of [
  ['a send inside a composite state that another send ends', 'Packing -> Cancelled', 'Due -> Paid', 'Due'],
  ['a send that ends the composite state another send is in', 'Due -> Paid', 'Packing -> Cancelled', 'Packing'],
  ['two sends that leave a composite state for different states', 'Packing -> Cancelled', 'Due -> Refused', 'Due'],
])
  test(name + ' can’t share a phase with it', () => {
    const found = problem(play(active, ...enter, '%%@send ' + first, '%%@send ' + second))
    assert.deepEqual([found.code, found.line, found.at], ['E_CONFLICT', '%%@send ' + second, at])
  })

test('a send to a join can share a phase with the one that cancels everything around it', () => {
  const graph = active + '\nstate meet <<join>>\nDue --> meet\nPacking --> meet'
  const { transcript } = told(play(graph, ...enter, '%%@send Due -> meet', '%%@send Packing -> Cancelled'))
  assert.equal(transcript[0].outcome, 'Now: Cancelled')
})

test('a start that leads out of its composite state ends it, and the other region stops', () => {
  const graph = 'state Active {\n[*] --> Late\nEarly\n--\n[*] --> Due\n}\nstate Other {\nLate\n}\nPlaced --> Active'
  const [{ events, outcome }] = told(play(graph, '%%@send Placed -> Active')).transcript
  assert.deepEqual(events, ['Placed → Active', 'Start of Active → Late', 'Start of Active → Due'])
  assert.equal(outcome, 'Now: Late')
})

test('several arrows between two states need the text of one', () => {
  const { code, at, repair } = problem(play('a --> b : card\na --> b : cash', '%%@send a -> b'))
  assert.deepEqual([code, at, repair], [
    'E_REFERENCE', 'b', 'End the send with the text of its arrow: "card" or "cash".',
  ])
})

test('a send without text takes the arrow without text', () => {
  const view = value(parse(play('a --> b : card\na --> b', '%%@send a -> b')))
  assert.equal(view.story.steps[0].timed[0].transfers[0].key, 'a>b#2')
})

test('text for an arrow that has none is refused at the text', () => {
  const { code, at } = problem(play('a --> b', '%%@send a -> b "card"'))
  assert.deepEqual([code, at], ['E_REFERENCE', '"card"'])
})

test('a line break in the text of an arrow is a space in a send, and markup characters are allowed', () => {
  const graph = 'a --> b : two<br/>lines\na --> b : 5 * 3'
  assert.deepEqual(told(play(graph, '%%@send a -> b "two lines"')).transcript[0].events, ['a → b · two lines'])
  assert.deepEqual(told(play(graph, '%%@send a -> b "5 * 3"')).transcript[0].events, ['a → b · 5 * 3'])
})

test('a story can’t start one branch of a split by hand', () => {
  const { code, at } = problem(play('state split <<fork>>\nsplit --> a\nsplit --> b', '%%@send split -> a'))
  assert.deepEqual([code, at], ['E_CONFLICT', 'split'])
})

test('a choice that a start runs into is reported at the send that entered the composite state', () => {
  const graph = [
    'state split <<fork>>', 'state check <<choice>>', 'state Ship {', '[*] --> check', 'check --> Van', '}',
    'Placed --> split', 'split --> Left', 'split --> Right', 'Left --> Ship', 'Right --> Done',
  ].join('\n')
  const { code, line, at, repair } = problem(play(graph, '%%@send Placed -> split', '%%@then',
    '%%@send Left -> Ship', '%%@send Right -> Done'))
  assert.deepEqual([code, line, at], ['E_CONFLICT', '%%@send Left -> Ship', 'Ship'])
  assert.match(repair, /%%@send check -> Van/)
})

for (const [name, graph, commands, repair] of [
  ['has ended', 'a --> [*]', ['%%@send a -> end', '%%@then', '%%@send a -> end'], /has ended/],
  ['waits at a join the story never filled', 'state meet <<join>>\na --> meet\nb --> meet',
    ['%%@send a -> meet', '%%@then', '%%@send b -> meet'], /before the split/],
])
  test('a send after everything ' + name + ' says so', () => {
    const found = problem(play(graph, ...commands))
    assert.equal(found.code, 'E_CONFLICT')
    assert.match(found.repair, repair)
  })

test('an unknown state lists every name a send can use, spelled for a command', () => {
  const graph = 'state Active {\n[*] --> a.b\n--\n[*] --> c\n}\nnote right of c : Ready\n[*] --> Active'
  const { at, repair } = problem(play(graph, '%%@send Active.start -> c'))
  assert.equal(at, 'Active.start')
  assert.equal(repair, 'Use one of: "a.b", c, Active, Active.1.start, Active.2.start, start.')
})

test('the least time for a step counts the phases that Relay adds', () => {
  const body = play(active, '%%@send Placed -> Active').replace('"Go"', '"Go" for 2100ms')
  assert.deepEqual([problem(body).code, problem(body).repair], ['E_SYNTAX', 'Use at least 2200ms.'])
})

test('a phone shows the whole composite state while only its heading can say where something is', () => {
  const graph = 'state Busy {\na\nb\n}\nPlaced --> Busy\nBusy --> Done'
  const { focus, transcript } = told(play(graph, '%%@send Placed -> Busy', '%%@step rest "Rest"'))
  assert.deepEqual(focus[1], { nodes: ['a', 'b'], routes: [], steps: ['rest'] })
  assert.equal(transcript[1].outcome, 'Now: Busy')
})

test('a phone shows the whole composite state when a send from inside leaves it', () => {
  const { focus } = told(play(active, '%%@send Placed -> Active', '%%@step stop "Stop"', '%%@send Packing -> Cancelled'))
  assert.deepEqual(focus[1].nodes, [
    'start of Active 1', 'Packing', 'Packed', 'start of Active 2', 'Due', 'Paid', 'Cancelled',
  ])
})

test('a phone keeps a join in view while something waits at it and another branch moves', () => {
  const graph = [
    'state split <<fork>>', 'state meet <<join>>', 'Placed --> split', 'split --> Charging', 'split --> Packing',
    'Charging --> Charged', 'Charged --> meet', 'Packing --> meet', 'meet --> Sent',
  ].join('\n')
  const { focus } = told(play(graph, '%%@send Placed -> split', '%%@then', '%%@send Packing -> meet',
    '%%@step charge "Charge"', '%%@send Charging -> Charged'))
  assert.deepEqual(focus[1].nodes, ['meet', 'Charging', 'Charged'])
})

test('a step before the first send says nothing is anywhere and keeps the whole drawing on a phone', () => {
  const { focus, transcript } = told(play('a --> b', '%%@step move "Move"', '%%@send a -> b'))
  assert.deepEqual(focus[0], { nodes: ['a', 'b'], routes: [], steps: ['go'] })
  assert.deepEqual(transcript[0], { id: 'go', caption: 'Go', events: [], outcome: '' })
})

test('a second visit to a choice names what led there this time, and an end names its composite state', () => {
  const graph = [
    'state check <<choice>>', 'a --> check', 'b --> check', 'check --> b', 'check --> Ship',
    'state Ship {', 'Van --> [*]', '[*] --> Van', '}',
  ].join('\n')
  const { transcript } = told(play(graph, '%%@send a -> check', '%%@then', '%%@send check -> b',
    '%%@step again "Again"', '%%@send b -> check', '%%@then', '%%@send check -> Ship', '%%@then',
    '%%@send Van -> Ship.end'))
  assert.deepEqual(transcript.map(({ events, outcome }) => [events, outcome]), [
    [['a → one or the other', 'a → b'], 'Now: b'],
    [['b → one or the other', 'b → Ship', 'Start of Ship → Van', 'Van → End of Ship'], 'Now: Ship, finished'],
  ])
})

test('a rename follows a composite state into the name of a region’s start', () => {
  const graph = 'state Active {\n[*] --> a\n[*] --> b\n--\n[*] --> c\n}'
  const markdown = '~~~mermaid\n' + play(graph, '%%@send Active.1.start -> a') + '\n~~~\n'
  const document = value(compileDocument(markdown, { strict: true }))
  const edit = value(renamePart(document, { root: 0, view: 'diagram', id: 'Active' }, 'Live.now'))
  assert.equal(edit.markdown, markdown.replace('state Active', 'state Live.now').replace('Active.1', '"Live.now".1'))
})

const split = 'state both <<fork>>\nPlaced --> both\nboth --> Paid\nboth --> Packing'
for (const [name, graph, commands, at, repair] of [
  ['the send that reached the choice, with the text its way out needs',
    split + '\nstate which <<choice>>\nboth --> which\nPaid --> Sent\nwhich --> Out : one\nwhich --> Out : two',
    ['%%@send Placed -> both', '%%@then', '%%@send Paid -> Sent'],
    'both', 'Add %%@then and %%@send which -> Out "one", or another way out.'],
  ['the send that entered the composite state of a start before the choice',
    split + '\nstate Busy {\nstate which <<choice>>\n[*] --> which\nwhich --> Out\n}\nPaid --> Busy\nPacking --> Sent',
    ['%%@send Placed -> both', '%%@then', '%%@send Paid -> Busy', '%%@send Packing -> Sent'],
    'Busy', 'Add %%@then and %%@send which -> Out, or another way out.'],
])
  test('a step that ends on a choice points at ' + name, () => {
    const found = problem(play(graph, ...commands))
    assert.deepEqual([found.code, found.at, found.repair], ['E_CONFLICT', at, repair])
  })

for (const [name, graph, state, send] of [
  ['a split', split, 'Paid', 'Placed -> both'],
  ['a start inside a composite state', 'state Busy {\n[*] --> a\n}\nPlaced --> Busy', 'a', 'Placed -> Busy'],
  ['a split that only leads to itself', 'state one <<fork>>\none --> one\none --> a\nb --> c', 'a', 'idle -> paid'],
])
  test('the repair for a state command never sends from ' + name, () => {
    const { code, repair } = problem(play(graph, '%%@state ' + state + ' running'))
    assert.equal(code, 'E_UNSUPPORTED')
    assert.ok(repair.includes('%%@send ' + send + '.'), repair)
  })

test('nothing is said about a composite state or an end while the last thing in it is moving', async () => {
  const graph = split + '\nstate Busy {\na --> b\n}\nPaid --> [*]\nPacking --> a'
  const body = play(graph, '%%@send Placed -> both', '%%@then', '%%@send Paid -> end', '%%@then',
    '%%@send Packing -> a', '%%@then', '%%@send a -> b')
  const view = value(parse(body))
  const { timed, id } = view.story.steps[0]
  const said = timed.map(({ depart }) => nowWords(view, whereabouts(view, { step: id, t: depart + 1 })))
  assert.deepEqual(said, ['', '', 'Now: Packing', '', ''])
})

test('nothing is said about a composite state while one inside it goes on to a state beside it', () => {
  const graph = 'state Outer {\nstate Inner {\na\n}\nInner --> b\n}\nPlaced --> Inner'
  const view = value(parse(play(graph, '%%@send Placed -> Inner', '%%@then', '%%@send Inner -> b')))
  const { timed: [, leaving], id } = view.story.steps[0]
  const said = (t) => nowWords(view, whereabouts(view, { step: id, t }))
  assert.deepEqual([said(leaving.depart), said(leaving.arrive)], ['', 'Now: b'])
})

const targets = Array.from({ length: 13 }, (_, i) => 'many --> m' + i).join('\n')
const forks = Array.from({ length: 13 }, (_, i) => 'f' + i)
const inARow = [...forks.map((id) => `state ${id} <<fork>>`), ...forks.map((id, i) => id + ' --> ' + (forks[i + 1] ?? 'Done'))].join('\n')
for (const [name, graph, long] of [
  ['too many at once', 'state many <<fork>>\n' + targets, 'many'],
  ['too many splits in a row', inARow, 'f0'],
])
  test('of two sends together, the one that leads to ' + name + ' is reported', () => {
    const cause = '%%@send Paid -> ' + long
    const body = play(split + '\n' + graph + `\nPaid --> ${long}\nPacking --> Sent`,
      '%%@send Placed -> both', '%%@then', cause, '%%@send Packing -> Sent')
    const { code, line } = problem(body)
    assert.deepEqual([code, line], ['E_LIMIT', cause])
  })

test('the thirteenth of the sends an author writes together is reported', () => {
  const ids = (n, from = 0) => Array.from({ length: n }, (_, i) => 's' + (i + from))
  const graph = ['state a <<fork>>', 'state b <<fork>>', 'z --> a', ...ids(11).map((id) => 'a --> ' + id), 'a --> b',
    ...ids(2, 11).map((id) => 'b --> ' + id), ...ids(13).map((id) => id + ' --> y')].join('\n')
  const sends = (n) => ids(n).map((id) => `%%@send ${id} -> y`)
  const body = (n) => play(graph, '%%@send z -> a', '%%@step all "All"', ...sends(n))
  value(parse(body(12)))
  const { code, line, repair } = problem(body(13))
  assert.deepEqual([code, line, repair], ['E_LIMIT', '%%@send s12 -> y', 'Put some of them after %%@then.'])
})
