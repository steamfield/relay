/** Which messages become steps, and which stay just in the drawing. */
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { compile } from '@steamfield/relay'
import { decodeScene, encodeScene } from '@steamfield/relay/payload'
import { parse } from '@steamfield/relay/source'
import { frameAt, outcome } from '@steamfield/relay/story'
import { value } from './fixtures.mjs'

const header = 'sequenceDiagram\n%%@relay 1\n'
const read = (body) => value(parse(header + body))
const played = (step) => step.timed.map((phase) => phase.transfers.map((t) => t.key))
const marks = (block) => block.branches.map((branch) => branch.taken)

const decision = `%%@step order "Order"
Shop->>Bank: Pay
alt Approved
  %%@step approved "Success"
  Bank-->>Shop: Approved
  %%@state Shop done
else Declined
  %%@step declined "Failure"
  Bank-->>Shop: Declined
  %%@state Shop failed "Try again"
end
Shop->>Log: Record`

for (const [choice, taken, skipped, key, state] of [
  ['Approved', 'approved', 'declined', 'Bank>Shop', 'done'],
  ['Declined', 'declined', 'approved', 'Bank>Shop#2', 'failed'],
])
  test('taking ' + choice + ' keeps the message after the block in the selected step', () => {
    const body = decision.replace(choice + '\n', choice + '\n  %%@take\n')
    const view = read(body)
    assert.deepEqual(view.story.steps.map((step) => [step.id, played(step)]), [
      ['order', [['Shop>Bank']]], [taken, [[key], ['Shop>Log']]],
    ])
    assert.deepEqual(marks(view.sequence.items[1]), [taken === 'approved', taken === 'declined'])
    assert.equal(value(outcome(view, taken)).facts.Shop.state, state)
    assert.equal(view.notes.length, 1)
    assert.match(view.notes[0], new RegExp('Step ' + skipped + ' .*play.*branch.*taken', 'i'))
  })

test('a skipped step leaves its label in its own branch and never changes the current step', () => {
  const body = decision.replace('  %%@step approved "Success"\n', '')
  const view = read(body)
  const [step] = view.story.steps
  assert.deepEqual(played(step), [['Shop>Bank'], ['Bank>Shop'], ['Shop>Log']])
  assert.deepEqual(view.sequence.items[1].branches[1].items, [
    { type: 'message', key: 'Bank>Shop#2' },
    { type: 'state', key: 'item-5', part: 'Shop', state: 'failed', detail: 'Try again' },
  ])
  assert.deepEqual(step.timed.flatMap((p) => p.states ?? []), ['item-4'])
  assert.equal(value(outcome(view, 'order')).facts.Shop.state, 'done')
})

test('a skipped step does not use one of the sixty places in a story', () => {
  const pauses = Array.from({ length: 58 }, (_, i) => '%%@step pause' + i + ' "Wait"')
  const { story } = read(decision + '\n' + pauses.join('\n'))
  assert.deepEqual([story.steps.length, story.steps.at(-1).id], [60, 'pause57'])
})

test('the transcript reads the chosen edge and focus skips the other branch', async () => {
  const body = `%%@step send "Send"
alt In stock
  Shop->>Stock: Reserve
else Sold out
  Shop->>Mail: Request a reminder
  %%@take
end`
  const { story, transcript, focus } = value(await compile(header + body))
  assert.equal(story.steps[0].timed[0].transfers[0].label, '')
  assert.deepEqual(transcript, [{
    id: 'send', caption: 'Send', events: ['Shop → Mail · Request a reminder · Delivered'], outcome: '',
  }])
  assert.deepEqual(focus, [{ nodes: ['Shop', 'Mail'], routes: ['Shop>Mail'], steps: ['send'] }])
})

test('a take inside a ground applies to the innermost choice', () => {
  const view = read(`alt Cash
  alt Exact
    A->>B: Pay
  else Change
    rect blue
      %%@take
      B->>A: Give change
    end
  end
else Card
  A->>C: Charge
end`)
  const [outer] = view.sequence.items
  assert.deepEqual(marks(outer), [true, false])
  assert.deepEqual(marks(outer.branches[0].items[0]), [false, true])
  assert.deepEqual(view.story.steps.map(played), [[['B>A']]])
})

for (const [name, body, selected, messages] of [
  ['a loop once', 'loop Daily\nA->>B: Check', [true], ['A>B']],
  ['an optional message by default', 'opt Receipt\nA->>B: Send', [true], ['A>B']],
  ['an explicitly taken option', 'opt Receipt\n%%@take\nA->>B: Send', [true], ['A>B']],
  ['only the critical body by default', 'critical Pay\nA->>B: Pay\noption Fail\nB->>A: No',
    [true, false], ['A>B']],
  ['the critical body and its selected option',
    'critical Pay\nA->>B: Pay\noption Fail\nB->>A: No\noption Timeout\n%%@take\nA->>C: Retry',
    [true, false, true], ['A>B', 'A>C']],
])
  test('an automatic story plays ' + name, () => {
    const view = read(body + '\nend')
    assert.deepEqual(marks(view.sequence.items[0]), selected)
    assert.deepEqual(view.story.steps.flatMap(played).flat(), messages)
  })

for (const [take, last] of [[false, 'B>C'], [true, 'B>A']])
  test(take ? 'a taken break ends the story after its body' : 'a break normally skips its body', () => {
    const body = 'A->>B: Start\nbreak Cancel\n' + (take ? '%%@take\n' : '') + 'B->>A: Stop\nend\nB->>C: Go'
    const view = read(body)
    assert.deepEqual(marks(view.sequence.items[1]), [take])
    assert.deepEqual(view.story.steps.map(played), [[['A>B']], [[last]]])
    assert.deepEqual(view.sequence.items[2], { type: 'message', key: 'B>C' })
  })

const together = `par Notify
  Shop->>Email: Send receipt
and Pack
  Shop->>Stock: Reserve
  Stock-->>Shop: Reserved
end`

test('without step headings each parallel round gets one caption and the longer branch carries on', () => {
  const view = read(together)
  assert.deepEqual(marks(view.sequence.items[0]), [true, true])
  const { steps, total } = view.story
  assert.equal(total, 3600)
  assert.deepEqual(steps.map((s) => [s.id, played(s)]), [
    ['message-1', [['Shop>Email', 'Shop>Stock']]], ['message-2', [['Stock>Shop']]],
  ])
  assert.equal(steps[0].caption, 'Shop to Email: Send receipt. Shop to Stock: Reserve.')
})

test('a written step waits for all parallel rounds before sending its next message', () => {
  const view = read('%%@step buy "Buy"\n' + together + '\nShop->>Log: Record')
  const { steps } = view.story
  assert.equal(steps.length, 1)
  assert.deepEqual(played(steps[0]), [['Shop>Email', 'Shop>Stock'], ['Stock>Shop'], ['Shop>Log']])
  assert.deepEqual([steps[0].settleAt, steps[0].end], [2100, 3600])
  assert.deepEqual(value(frameAt(view, 700)).flights.map((t) => t.key), ['Stock>Shop'])
})

const parallel = (n, text) => 'par Work\n' + Array(n).fill('A->>B: ' + text).join('\nand Work\n') + '\nend'

test('six full-length messages and names publish as one single-line caption', async () => {
  const first = 'a'.repeat(39)
  const last = 'b'.repeat(40)
  const label = first + '<br/>' + last
  const a = 'participant A as ' + label
  const b = 'participant B as ' + 'c'.repeat(39) + '<br/>' + last
  const scene = value(await compile(header + a + '\n' + b + '\n' + parallel(6, label)))
  const { story, transcript } = value(decodeScene(value(encodeScene(scene))))
  const name = first + ' ' + last
  const recipient = 'c'.repeat(39) + ' ' + last
  const sentence = name + ' to ' + recipient + ': ' + name + '.'
  const caption = Array(6).fill(sentence).join(' ')
  assert.ok(story)
  assert.deepEqual(story.steps.map((s) => s.caption), [caption])
  assert.deepEqual(transcript.map((s) => s.caption), [caption])
  const event = name + ' → ' + recipient + ' · ' + name + ' · Delivered'
  assert.deepEqual(transcript[0].events, Array(6).fill(event))
})

const choice = 'alt Yes\nA->>B: Go\nelse No\nB->>A: Stop\nend'
for (const [name, body, code, line, token, reason] of [
  ['take before a block', '%%@take\n' + choice, 'E_SYNTAX', 3, /take/, /branch|block|alt/i],
  ['take after end', choice + '\n%%@take', 'E_SYNTAX', 8, /take/, /branch|block|alt/i],
  ['take in a loop', 'loop Daily\n%%@take\nA->>B: Go\nend', 'E_SYNTAX', 4, /take/, /loop|alt/i],
  ['take in parallel', together.replace('and Pack', 'and Pack\n%%@take'), 'E_SYNTAX', 6, /take/, /par|alt/i],
  ['a second take', 'alt Yes\n%%@take\nA->>B: Go\nelse No\n%%@take\nB->>A: Stop\nend',
    'E_CONFLICT', 7, /take/, /take|branch/i],
  ['a step inside par', together.replace('and Pack', 'and Pack\n%%@step s "Pack"'),
    'E_SYNTAX', 6, /step/, /before|above/i],
  ['a seven-branch par', parallel(7, 'Send'), 'E_LIMIT', [3, 15], /par|and/, /six|6/i],
  ['the same step in two branches', decision.replace('step declined', 'step approved'),
    'E_CONFLICT', 10, /^approved$/, /step/i],
  ['a poster for a skipped step', '%%@poster declined\n' + decision, 'E_REFERENCE', 3, /^declined$/, /step/i],
])
  test(name + ' is refused where it was written', () => {
    const input = header + body
    const result = parse(input)
    assert.equal(result.ok, false)
    assert.deepEqual(result.diagnostics.map((d) => d.code), [code])
    const [{ range, message, repair }] = result.diagnostics
    assert.ok([line].flat().includes(range.line), 'line ' + range.line)
    assert.match(input.slice(range.start, range.end), token)
    assert.ok(message && repair)
    assert.match(message + ' ' + repair, reason)
  })
