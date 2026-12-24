/** The rules for where something is in a state diagram, which its compiler, drawing and published check share. */
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { parse } from '@steamfield/relay/source'
import { nowWords } from '../dist/story/state-names.js'
import { arrive, begin, canLeave, depart, follow, whereabouts } from '../dist/story/states.js'
import { value } from './fixtures.mjs'
import { scene, steps, storyOf } from './state-play-fixtures.mjs'

const viewOf = (...lines) => value(parse(['stateDiagram-v2', ...lines].join('\n')))

/** Sends each phase, written as `a>b c>d`, with what follows by itself, and says where that leaves things. */
function sent(view, ...phases) {
  let place = begin(view, phases[0].split('>')[0])
  const added = []
  for (const phase of phases) {
    const sends = phase.split(' ').map((key) => {
      const { id, from, to } = view.edges.find((edge) => edge.id === key.replaceAll('_', ' '))
      return { key: id, from, to }
    })
    for (const { from } of sends) assert.ok(canLeave(view, place, from), 'nothing can leave ' + from)
    const next = follow(view, arrive(view, depart(view, place, sends), sends), 12)
    added.push(...next.phases.map((round) => round.map(({ key }) => key)))
    place = next.place
  }
  const joins = [...place.arrived].map(([id, links]) => [id, links.size])
  return { place, added, now: [...place.now].sort(), joins }
}

for (const { id, now, joins, words } of steps)
  test('the order is where the mock says after the step ' + id, () => {
    const at = whereabouts(scene, { step: id, t: scene.story.steps.find((step) => step.id === id).settleAt })
    assert.deepEqual([at.now, at.joins], [now, joins])
    assert.equal(nowWords(scene, at), words)
  })

test('nothing is current before the first step or while the first send is on its way', () => {
  assert.deepEqual(whereabouts(scene, { step: null, t: 0 }), { now: [], joins: [], taken: [] })
  assert.deepEqual(whereabouts(scene, { step: 'place', t: 699 }), {
    now: [], joins: [], taken: ['start of diagram>placed'], moving: ['start of diagram>placed'],
  })
  assert.equal(nowWords(scene, { now: [], joins: [], taken: [] }), '')
})

test('a send has left its state before it arrives, and a step forgets what the last one travelled', () => {
  const { start } = scene.story.steps[2]
  assert.deepEqual(whereabouts(scene, { step: 'ship', t: start }), {
    now: [], joins: [{ id: 'meet', here: 1, of: 2 }], taken: ['charging>meet'], moving: ['charging>meet'],
  })
  const { now, joins, taken } = whereabouts(scene, { step: 'ship', t: start + 1400 })
  assert.deepEqual([now, joins], [['Shipping'], []])
  assert.deepEqual(taken, [
    'charging>meet', 'meet>Shipping', 'start of Shipping 1>moving', 'start of Shipping 2>due',
  ])
})

const regions = viewOf(
  'state Active {', '[*] --> a', 'a --> b', '--', '[*] --> c', 'c --> [*]', '}',
  'idle --> Active', 'idle --> b', 'Active --> done', 'b --> done', 'Active --> Active',
)
for (const [name, phases, now] of [
  ['entering a composite state starts every region', ['idle>Active'], ['Active', 'a', 'c']],
  ['entering a state inside starts the other regions', ['idle>b'], ['Active', 'b', 'c']],
  ['a composite state left by its own link ends with everything in it', ['idle>Active', 'Active>done'], ['done']],
  ['a composite state left from inside ends its other region', ['idle>b', 'b>done'], ['done']],
  ['a region that has finished stays while the other goes on',
    ['idle>Active', 'c>end_of_Active_2', 'a>b'], ['Active', 'b', 'end of Active 2']],
  ['a composite state that links to itself starts again', ['idle>Active', 'a>b', 'Active>Active'], ['Active', 'a', 'c']],
  ['a story that begins inside a composite state has its other region running', ['a>b'], ['Active', 'b', 'c']],
])
  test(name, () => assert.deepEqual(sent(regions, ...phases).now, now))

const joined = viewOf(
  'state split <<fork>>', 'state meet <<join>>',
  'state Active {', 'a --> a2', '--', 'c --> c2', '}',
  'idle --> split', 'split --> a', 'split --> c', 'a --> meet', 'c --> meet', 'a2 --> stopped',
  'meet --> done', 'done --> idle', 'Active --> stopped',
)
test('a split makes all its branches current in one phase of its own', () => {
  const { now, added } = sent(joined, 'idle>split')
  assert.deepEqual([now, added], [['Active', 'a', 'c'], [['split>a', 'split>c']]])
})
test('a composite state stays current while one of its regions waits at a join outside', () => {
  const { place, now, joins } = sent(joined, 'idle>split', 'a>meet')
  assert.deepEqual([now, joins], [['Active', 'c'], [['meet', 1]]])
  assert.equal(canLeave(joined, place, 'meet'), false)
  assert.equal(nowWords(joined, { now, joins: [], taken: [] }), 'Now: c')
})
for (const [name, phases] of [
  ['one after the other', ['idle>split', 'a>meet', 'c>meet']],
  ['in the other order', ['idle>split', 'c>meet', 'a>meet']],
  ['together', ['idle>split', 'a>meet c>meet']],
])
  test('a join opens when both have arrived ' + name + ', and leaving it ends the composite state', () => {
    assert.deepEqual(sent(joined, ...phases).joins, [['meet', 2]])
    assert.deepEqual(sent(joined, ...phases, 'meet>done').now, ['done'])
  })
test('a second visit to a join counts from zero', () => {
  const again = ['idle>split', 'a>meet c>meet', 'meet>done', 'done>idle', 'idle>split', 'a>meet']
  assert.deepEqual(sent(joined, ...again).joins, [['meet', 1]])
})
for (const [name, phases] of [
  ['in a later phase', ['idle>split', 'c>meet', 'a>a2', 'a2>stopped']],
  ['in the same phase', ['idle>split', 'a>a2', 'a2>stopped c>meet']],
])
  test('cancelling out of one region takes back the arrival of the other ' + name, () => {
    const { now, joins } = sent(joined, ...phases)
    assert.deepEqual([now, joins], [['stopped'], []])
  })

test('a second arrival along the same arrow doesn’t open a join', () => {
  const view = viewOf(
    'state split <<fork>>', 'state meet <<join>>', 'x --> split', 'split --> a', 'split --> b',
    'a --> meet', 'b --> a', 'b --> meet', 'meet --> out',
  )
  const { place, joins } = sent(view, 'x>split', 'a>meet b>a', 'a>meet')
  assert.deepEqual(joins, [['meet', 1]])
  assert.equal(canLeave(view, place, 'meet'), false)
})

test('sends that leave together end the same composite states in either order', () => {
  const view = viewOf(
    'state G {', 'state inner <<join>>', '}', 'state H {', 'b', '}', 'state outer <<join>>',
    'b --> inner', 'G --> out', 'inner --> outer', 'H --> z',
  )
  for (const together of ['G>out inner>outer', 'inner>outer G>out'])
    assert.deepEqual(sent(view, 'b>inner', together).now, ['out'])
})

test('a start that leads to a split goes on, and one that leads to a choice waits there', () => {
  const view = viewOf(
    'state both <<fork>>', 'state which <<choice>>',
    'state Busy {', '[*] --> both', 'both --> a', 'both --> b', '--', '[*] --> which', 'which --> c', 'which --> d', '}',
    'idle --> Busy',
  )
  const { now, added } = sent(view, 'idle>Busy')
  assert.deepEqual(now, ['Busy', 'a', 'b', 'which'])
  assert.deepEqual(added, [
    ['start of Busy 1>both', 'start of Busy 2>which'], ['both>a', 'both>b'],
  ])
})

test('a start with two ways out waits for the author to choose', () => {
  const view = viewOf('state Busy {', '[*] --> a', '[*] --> b', '}', 'idle --> Busy')
  assert.deepEqual(sent(view, 'idle>Busy').now, ['Busy', 'start of Busy'])
})

test('splits that lead to each other stop one phase past the limit', () => {
  const view = viewOf('state one <<fork>>', 'state two <<fork>>', 'idle --> one', 'one --> two', 'two --> one')
  const sends = [{ key: 'idle>one', from: 'idle', to: 'one' }]
  assert.equal(follow(view, arrive(view, depart(view, begin(view, 'idle'), sends), sends), 3).phases.length, 4)
})

test('a story can begin with a move from a region to a join outside', () => {
  const { now, joins } = sent(joined, 'a>meet')
  assert.deepEqual([now, joins], [['Active'], [['meet', 1]]])
})

test('a story can’t begin by leaving a join', () => {
  assert.equal(canLeave(joined, begin(joined, 'meet'), 'meet'), false)
})

for (const [name, lines, phases, words] of [
  ['a composite state without a start is named itself', ['state Busy {', 'a', '}', 'idle --> Busy'], [['idle>Busy']], 'Now: Busy'],
  ['only the innermost composite state is named',
    ['state Busy {', '[*] --> Deep', 'state Deep {', 'a', '}', '}', 'idle --> Busy'],
    [['idle>Busy'], ['start of Busy>Deep']], 'Now: Deep'],
  ['a composite state with nothing left to do says so',
    ['state Busy {', '[*] --> [*]', 'a', '}', 'idle --> Busy'],
    [['idle>Busy'], ['start of Busy>end of Busy']], 'Now: Busy, finished'],
  ['a join says how many have arrived when nothing else is current',
    ['state meet <<join>>', 'a --> meet', 'b --> meet'], [['a>meet']], 'Now: 1 of 2 here'],
])
  test(name, () => {
    const view = viewOf(...lines)
    const story = storyOf(view, [{ id: 'one', phases }])
    assert.equal(nowWords(view, whereabouts({ ...view, story }, { step: 'one', t: story.total })), words)
  })
