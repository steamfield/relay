/** A state story travels only along its arrows. Its sends also tell the story in words and on a phone. */
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { renamePart } from '@steamfield/relay/author'
import { compileDocument } from '@steamfield/relay/markdown'
import { parse } from '@steamfield/relay/source'
import { stateAccount } from '../dist/story/state-account.js'
import { value } from './fixtures.mjs'
import { order, orderSteps, scene, source, storyOf } from './state-play-fixtures.mjs'

const read = (body) => value(parse(body))
const fence = (body) => '~~~mermaid\n' + body + '\n~~~\n'
const play = (graph, ...commands) =>
  ['stateDiagram-v2', graph, '%%@relay 1', '%%@step go "Go"', ...commands].join('\n')
const keys = (view) => view.story.steps.flatMap(({ timed }) =>
  timed.map(({ transfers }) => transfers.map(({ key }) => key)))

const captions = {
  place: 'The order comes in',
  pay: 'The card is approved, so the order is paid',
  pack: 'It’s in stock, so it goes to the warehouse',
  deliver: 'The parcel leaves and arrives',
}

test('the order takes the choice and the extra trip into Shipping before the delivery step', () => {
  const nodes = [
    'placed', 'paid', 'packing', 'moving', 'delivered', 'refunded', 'check',
    'start of diagram', 'start of Shipping', 'end of diagram',
  ].map((id) => ({ id }))
  const edges = orderSteps.flatMap(({ phases }) => phases.flat()).map((key) => {
    const id = key.replace('+', '')
    const [from, to] = id.split('>')
    return { id, from, to }
  })
  assert.deepEqual(read(order).story, storyOf({ nodes, edges }, orderSteps, captions))
})

test('the order names the state before the choice and gives the reason for each transition', () => {
  const events = [
    ['Start → Placed'],
    ['Placed → Paid · card approved'],
    ['Paid → one or the other', 'Paid → Shipping · in stock', 'Start of Shipping → Packing'],
    ['Packing → On its way', 'Shipping → Delivered · arrives'],
  ]
  assert.deepEqual(stateAccount(read(order)).transcript, orderSteps.map(({ id, words }, i) => ({
    id, caption: captions[id], events: events[i], outcome: words,
  })))
})

test('the phone shows all of Shipping on the steps that enter and leave it', () => {
  assert.deepEqual(stateAccount(read(order)).focus, [
    { steps: ['place'], nodes: ['placed', 'start of diagram'], routes: ['start of diagram>placed'] },
    { steps: ['pay'], nodes: ['placed', 'paid'], routes: ['placed>paid'] },
    {
      steps: ['pack'], nodes: ['paid', 'packing', 'moving', 'check', 'start of Shipping'],
      routes: ['check>Shipping', 'paid>check', 'start of Shipping>packing'],
    },
    {
      steps: ['deliver'], nodes: ['packing', 'moving', 'delivered', 'start of Shipping'],
      routes: ['Shipping>delivered', 'packing>moving'],
    },
  ])
})

test('the split and the two region starts each add one simultaneous round to the written sends', () => {
  assert.deepEqual(read(source).story, scene.story)
})

test('the regions transcript names both branches at the join and follows the order to its end', () => {
  assert.deepEqual(stateAccount(read(source)).transcript, scene.transcript)
})

test('the phone follows the two branches, their notes and both regions through the four steps', () => {
  assert.deepEqual(stateAccount(read(source)).focus, scene.focus)
})

test('a poster in Markdown selects the arrival of the added sends, without advancing the story', () => {
  const body = source.replace('%%@relay 1', '%%@relay 1\n  %%@poster ship')
  const { diagnostics, roots } = value(compileDocument(fence(body)))
  assert.deepEqual(diagnostics, [])
  assert.deepEqual(roots[0].views[0].story, { ...scene.story, poster: 9600 })
})

/** Check the occurrence in the command, even when the graph or an earlier send names the same state. */
function problem(body, code, token, ...words) {
  const result = parse(body)
  assert.equal(result.ok, false, body)
  assert.equal(result.diagnostics.length, 1)
  const [issue] = result.diagnostics
  const { range, message, repair } = issue
  assert.ok([code].flat().includes(issue.code), JSON.stringify(issue))
  assert.ok(message && repair)
  const start = body.lastIndexOf(token)
  assert.notEqual(start, -1)
  assert.deepEqual([range.start, range.end], [start, start + token.length])
  for (const word of words) assert.match(message + ' ' + repair, word)
  return repair
}

const split = 'state split <<fork>>\nPlaced --> split\nsplit --> Charging\nsplit --> Packing'
const join = split + '\nstate meet <<join>>\nCharging --> meet\nPacking --> meet\nmeet --> Sent'

test('the phone keeps the other current branch in view when only one branch moves', () => {
  const view = read(play(split + '\nPacking --> Packed', '%%@send Placed -> split',
    '%%@step pack "Pack"', '%%@send Packing -> Packed'))
  assert.deepEqual(stateAccount(view).focus[1], {
    steps: ['pack'], nodes: ['Charging', 'Packing', 'Packed'], routes: ['Packing>Packed'],
  })
})

test('a later step can only send from a current state, and names both states that are current', () => {
  const body = play(split + '\nPlaced --> Cancelled', '%%@send Placed -> split',
    '%%@step cancel "Cancel"', '%%@send Placed -> Cancelled')
  problem(body, 'E_CONFLICT', 'Placed', /Charging/, /Packing/)
})

test('one sender cannot take two different arrows in the same phase', () => {
  problem(play('Paid --> Sent\nPaid --> Refunded', '%%@send Paid -> Sent', '%%@send Paid -> Refunded'),
    'E_CONFLICT', 'Paid')
})

for (const [when, commands, missing] of [
  ['as the first move', [], [/Charging/, /Packing/]],
  ['after only one arrival', ['%%@send Placed -> split', '%%@then', '%%@send Packing -> meet', '%%@then'],
    [/Charging/]],
])
  test('leaving a join ' + when + ' points at the join and says who is missing', () => {
    problem(play(join, ...commands, '%%@send meet -> Sent'), 'E_CONFLICT', 'meet', ...missing)
  })

const ways = 'Placed --> Paid\nPaid --> Sent\nPaid --> Refunded\nClosed'
test('a send to an unknown state points to the missing name', () => {
  problem(play(ways, '%%@send Paid -> Shipped'), 'E_REFERENCE', 'Shipped')
})

// A missing transition can be reported as a missing link or a conflict with the direction of travel.
const transitionError = ['E_REFERENCE', 'E_CONFLICT']
for (const [why, target] of [['against the arrow', 'Placed'], ['without a link', 'Closed']])
  test('a send ' + why + ' points to the target and lists the actual ways out', () => {
    problem(play(ways, '%%@send Paid -> ' + target), transitionError, target, /Sent/, /Refunded/)
  })

const parallel = 'Placed --> Paid : charge\nPlaced --> Paid : voucher'
for (const [text, key] of [['charge', 'Placed>Paid'], ['voucher', 'Placed>Paid#2']])
  test('the text "' + text + '" picks its own arrow and never becomes a message', () => {
    const view = read(play(parallel, '%%@send Placed -> Paid "' + text + '"'))
    assert.deepEqual(view.story.steps[0].timed[0].transfers, [
      { from: 'Placed', to: 'Paid', key, reverse: false, label: '', tone: '', length: 1 },
    ])
    assert.deepEqual(stateAccount(view).transcript[0].events, ['Placed → Paid · ' + text])
  })

for (const [what, graph, labels] of [
  ['both alternatives', parallel, [/charge/, /voucher/]],
  ['the only link’s text', 'Placed --> Paid : card approved', [/card approved/]],
])
  test('a wrong link text points to the quoted argument and shows ' + what, () => {
    problem(play(graph, '%%@send Placed -> Paid "cash"'), transitionError, '"cash"', ...labels)
  })

const choice = 'state check <<choice>>\nPaid --> check\ncheck --> Sent\ncheck --> Refunded'
test('a step cannot stop on a choice', () => {
  problem(play(choice, '%%@send Paid -> check'), 'E_CONFLICT', 'check', /choice|then/i)
})

test('then can resolve a choice after the starts and fork have run in their own phases', () => {
  const graph = [
    'state Busy {', 'state split <<fork>>', '[*] --> split', 'split --> Packing', 'split --> Charging',
    '--', 'state check <<choice>>', '[*] --> check', 'check --> Sent', 'check --> Refunded', '}',
    'Placed --> Busy',
  ].join('\n')
  const view = read(play(graph, '%%@send Placed -> Busy', '%%@then', '%%@send check -> Sent'))
  assert.deepEqual(keys(view), [
    ['Placed>Busy'], ['start of Busy 1>split', 'start of Busy 2>check'],
    ['split>Packing', 'split>Charging'], ['check>Sent'],
  ])
})

const shipping = 'state Shipping {\n[*] --> Packing\n[*] --> Collecting\nPacking --> Sent\n}'
const active = 'state Active {\n[*] --> Packing\n[*] --> Collecting\n--\n[*] --> Due\nDue --> [*]\n}'
for (const [name, graph, commands, phases] of [
  ['a real state called start wins over the top-level mark', '[*] --> start\nstart --> Paid',
    ['%%@send start -> Paid'], [['start>Paid']]],
  ['Shipping.start chooses one of two ways into Shipping', shipping + '\nPaid --> Shipping',
    ['%%@send Paid -> Shipping', '%%@then', '%%@send Shipping.start -> Packing'],
    [['Paid>Shipping'], ['start of Shipping>Packing']]],
  ['Active.1.start names the first region while the second starts itself', active + '\nPaid --> Active',
    ['%%@send Paid -> Active', '%%@then', '%%@send Active.1.start -> Collecting'],
    [['Paid>Active'], ['start of Active 2>Due'], ['start of Active 1>Collecting']]],
])
  test(name, () => assert.deepEqual(keys(read(play(graph, ...commands))), phases))

test('a self link leaves its state current for the next send', () => {
  const view = read(play('Paid --> Paid : retry\nPaid --> Sent',
    '%%@send Paid -> Paid "retry"', '%%@then', '%%@send Paid -> Sent'))
  assert.deepEqual(keys(view), [['Paid>Paid'], ['Paid>Sent']])
})

test('a state cannot follow a link from its enclosing composite state backwards', () => {
  const graph = shipping + '\nShipping --> Packing'
  problem(play(graph, '%%@send Packing -> Shipping'), transitionError, 'Shipping', /Sent/)
})

test('a region can leave after the other has finished, ending the whole composite state', () => {
  const view = read(play(active + '\nPacking --> Cancelled', '%%@send Active.1.start -> Packing',
    '%%@then', '%%@send Due -> Active.2.end', '%%@then', '%%@send Packing -> Cancelled'))
  assert.equal(stateAccount(view).transcript[0].outcome, 'Now: Cancelled')
})

test('leaving from inside a composite state makes its other region unable to send', () => {
  const body = play(active + '\nPacking --> Cancelled', '%%@send Active.1.start -> Packing',
    '%%@then', '%%@send Packing -> Cancelled', '%%@then', '%%@send Due -> Active.2.end')
  problem(body, 'E_CONFLICT', 'Due', /Cancelled/)
})

test('a note is never a destination', () => {
  problem(play('Paid --> Sent\nnote right of Paid : Ready', '%%@send Paid -> "note 1"'),
    ['E_UNSUPPORTED', ...transitionError], '"note 1"')
})

test('an end has no way back to the state that reached it', () => {
  problem(play('Sent --> [*]', '%%@send Sent -> end', '%%@then', '%%@send end -> Sent'),
    transitionError, 'Sent')
})

test('the repair for a state write shows the send that would reach that state', () => {
  const body = play('Placed --> Paid', '%%@state Paid running')
  assert.match(problem(body, 'E_UNSUPPORTED', 'state'), /%%@send Placed -> Paid/)
})

for (const [command, metadata] of [
  ['owner Paid Sent', false], ['take', false], ['kind Paid client', true], ['rows Paid Sent', true],
])
  test('a state story refuses %%@' + command.split(' ')[0] + ' at the command name', () => {
    const move = play('Paid --> Sent', '%%@send Paid -> Sent')
    const body = metadata ? move.replace('%%@step', '%%@' + command + '\n%%@step') : move + '\n%%@' + command
    problem(body, 'E_UNSUPPORTED', command.split(' ')[0], /state diagram/i)
  })

const lines = (count, line) => Array.from({ length: count }, (_, i) => line(i + 1)).join('\n')
const chain = (count) => play([
  lines(count, (i) => 'state f' + i + ' <<fork>>'), 'A --> B', 'B --> C', 'C --> D', 'D --> f1',
  lines(count, (i) => 'f' + i + ' --> ' + (i === count ? 'Done' : 'f' + (i + 1))),
].join('\n'), '%%@send A -> B', '%%@then', '%%@send B -> C', '%%@then', '%%@send C -> D',
  '%%@then', '%%@send D -> f1')
const branches = (count) => play('state split <<fork>>\nPaid --> split\n' +
  lines(count, (i) => 'split --> s' + i), '%%@send Paid -> split')

test('four written phases and eight added ones fit in a step', () => {
  const { timed, settleAt } = read(chain(8)).story.steps[0]
  assert.deepEqual([timed.length, settleAt], [12, 8400])
})

test('twelve sends can leave a fork together', () => {
  assert.deepEqual(keys(read(branches(12))).map((round) => round.length), [1, 12])
})

for (const [what, body, send] of [
  ['a thirteenth phase', chain(9), '%%@send D -> f1'],
  ['a thirteenth simultaneous send', branches(13), '%%@send Paid -> split'],
])
  test(what + ' points to the author’s send that caused it', () => {
    const result = parse(body)
    assert.equal(result.ok, false)
    const [{ code, range }] = result.diagnostics
    assert.equal(code, 'E_LIMIT')
    assert.equal(range.line, body.split('\n').length)
    assert.ok(range.start < range.end && range.start >= body.indexOf(send) && range.end <= body.length)
  })

const full = [
  lines(2, (i) => 'state G' + i + ' {\ns' + i + '\n--\ns' + (i + 2) + '\n}'),
  lines(20, (i) => 's' + (i + 4)), lines(8, (i) => 'state c' + i + ' <<choice>>'),
  lines(8, (i) => 'note right of s' + i + ' : Note ' + i),
  lines(40, (i) => 's5 --> s6 : way ' + i),
].join('\n')

test('24 states, 16 marks and notes, 40 links and six groups including regions fit in one story', () => {
  const { nodes, edges, groups, story } = read(play(full, '%%@send s5 -> s6 "way 40"'))
  assert.deepEqual([nodes.length, edges.length, groups.length], [40, 40, 6])
  assert.equal(Object.keys(story.steps[0].checkpoint).length, 40)
})

test('a ninth note with eight marks exceeds the shared story limit at that note', () => {
  const body = play(full + '\nnote right of s9 : Extra', '%%@send s5 -> s6 "way 40"')
  problem(body, 'E_LIMIT', 'note right of s9 : Extra')
})

for (const [id, next, expected] of [
  ['Packing', 'Preparing', shippingStory('Shipping', 'Preparing')],
  ['Shipping', 'Delivery', shippingStory('Delivery', 'Packing')],
])
  test('renaming ' + id + ' changes graph and send references while keeping the caption and step ID', () => {
    const doc = value(compileDocument(shippingStory('Shipping', 'Packing'), { strict: true }))
    const edit = value(renamePart(doc, { root: 0, view: 'shop', id }, next))
    assert.equal(edit.markdown, expected)
  })

function shippingStory(group, part) {
  return fence([
    'stateDiagram-v2', 'state ' + group + ' {', '[*] --> ' + part, part + ' --> Sent', '}',
    '%%@relay 1', '%%@view shop "Shop"', '%%@step Packing "Packing in Shipping"',
    '%%@send ' + group + '.start -> ' + part, '%%@then', '%%@send ' + part + ' -> Sent',
  ].join('\n'))
}
