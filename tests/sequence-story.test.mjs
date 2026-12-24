/** How the commands between messages set the clock, the state of each participant and the still. */
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { compile } from '@steamfield/relay'
import { compileDocument } from '@steamfield/relay/markdown'
import { decodeScene, encodeScene } from '@steamfield/relay/payload'
import { parse, toView } from '@steamfield/relay/source'
import { frameAt, outcome } from '@steamfield/relay/story'
import { value } from './fixtures.mjs'
import { source, view as checkout } from './sequence-play-fixtures.mjs'

const header = 'sequenceDiagram\n%%@relay 1\n'
const read = (body) => value(parse(header + body))
const ask = '%%@step ask "Ask the bank"\n'
const pay = 'Shop->>Bank: Pay'
const reply = 'Bank-->>Shop: Paid'
const keys = (transfers) => transfers.map((t) => t.key)

test('checkout keeps the authored timeline and places both states without renumbering the branches', () => {
  assert.deepEqual(value(toView(value(parse(source)))), checkout)
})

test('a state changes on arrival, including when seeking back across the reply', () => {
  const view = value(parse(source))
  const at = (t) => value(frameAt(view, t)).facts.payments
  const waiting = { state: 'waiting', detail: 'For the bank’s answer', owner: null }
  assert.deepEqual(at(1399), { state: 'idle', detail: '', owner: null })
  assert.deepEqual(at(1400), waiting)
  assert.deepEqual(at(4600), { state: 'done', detail: '', owner: null })
  assert.deepEqual(at(4599), waiting)
})

test('a state target is a participant mention between the surrounding messages', () => {
  const input = header + ask + pay + '\n  %%@state Shop waiting "For approval"\n' + reply
  const { mentions } = value(parse(input))
  assert.deepEqual(mentions.map(({ range }) => [range.line, input.slice(range.start, range.end)]), [
    [4, 'Shop'], [4, 'Bank'], [5, 'Shop'], [6, 'Bank'], [6, 'Shop'],
  ])
})

test('step headings in a quoted fence keep their Markdown positions and separate the messages', () => {
  const body = [header.trim(), ask.trim(), pay, '  %%@step answer "Approval"', reply].join('\n')
  const markdown = ['~~~mermaid', ...body.split('\n'), '~~~'].map((line) => '> ' + line).join('\r\n')
  const { diagnostics, roots } = value(compileDocument(markdown, { mode: 'marker' }))
  assert.deepEqual(diagnostics, [])
  const [view] = roots[0].views
  const text = ({ start, end }) => markdown.slice(start, end)
  assert.deepEqual(view.actions.map(({ range }) => text(range)), [
    '%%@relay 1', '%%@step ask "Ask the bank"', '%%@step answer "Approval"',
  ])
  assert.deepEqual(view.story.steps.map((s) => [s.id, keys(s.timed[0].transfers)]), [
    ['ask', ['Shop>Bank']], ['answer', ['Bank>Shop']],
  ])
})

test('the marker alone makes one 1800 ms step per message using the visible names', () => {
  const view = read('participant c as Checkout\nparticipant p as Payments\nc->>p: Pay for order\np-->>c:')
  assert.ok(view.story)
  const { automatic, whole, poster, total, steps } = view.story
  assert.deepEqual([automatic, whole, poster, total], [true, true, 700, 3600])
  assert.deepEqual(steps.map((s) => [s.id, s.caption, s.start, s.settleAt, s.end]), [
    ['message-1', 'Checkout to Payments: Pay for order', 0, 700, 1800],
    ['message-2', 'Payments to Checkout', 1800, 2500, 3600],
  ])
  assert.deepEqual(keys(value(outcome(view, 'message-2')).outcomes), ['p>c'])
})

test('deleting just the step headings still applies the states at the corresponding arrivals', () => {
  const view = value(parse(source.replace(/^  %%@step .*\n/gm, '')))
  assert.deepEqual(view.story.steps.map((s) => [s.id, s.timed[0].states]), [
    ['message-1', undefined], ['message-2', ['item-4']], ['message-3', undefined], ['message-4', ['item-5']],
  ])
  assert.equal(value(frameAt(view, 2500)).facts.payments.state, 'waiting')
  assert.equal(value(frameAt(view, 6100)).facts.payments.state, 'done')
})

test('before Play the whole checkout has no selected step and no active state', () => {
  const still = value(outcome(value(parse(source))))
  assert.deepEqual([still.t, still.step, still.caption, still.flights, still.outcomes], [0, null, '', [], []])
  assert.equal(still.facts.payments.state, 'idle')
})

for (const [id, time] of [['charge', 1400], ['answer', 4600]])
  test('a poster choosing ' + id + ' shows that settled step before Play', () => {
    const view = value(parse(source.replace('%%@relay 1', '%%@relay 1\n  %%@poster ' + id)))
    assert.equal(view.story.whole, undefined)
    assert.equal(view.story.poster, time)
    assert.equal(value(outcome(view)).step, id)
    assert.deepEqual(value(outcome(view)), value(frameAt(view, time)))
  })

test('a repeated send has a separate flight and arrival for each message', () => {
  const view = read(ask + pay + '\nShop->>Bank: Confirm')
  const at = (t) => {
    const { outcomes, flights } = value(frameAt(view, t))
    return [keys(outcomes), keys(flights)]
  }
  assert.deepEqual(at(699), [[], ['Shop>Bank']])
  assert.deepEqual(at(700), [['Shop>Bank'], ['Shop>Bank#2']])
  assert.deepEqual(at(1400), [['Shop>Bank', 'Shop>Bank#2'], []])
})

test('a step with no messages holds its caption for the requested pause', () => {
  const view = read('%%@step wait "Wait here" for 4200ms\n' + ask + pay)
  const { step, caption, settled, flights, outcomes } = value(frameAt(view, 4199))
  assert.deepEqual([step, caption, settled, flights, outcomes], ['wait', 'Wait here', true, [], []])
  assert.equal(value(frameAt(view, 4200)).step, 'ask')
})

test('a state-only step changes the participant at the start of the pause', () => {
  const view = read(ask + pay + '\n%%@step wait "Wait"\n%%@state Shop waiting')
  assert.equal(value(frameAt(view, 3199)).facts.Shop.state, 'idle')
  const { step, facts, settled } = value(frameAt(view, 3200))
  assert.deepEqual([step, facts.Shop.state, settled], ['wait', 'waiting', true])
})

test('initial writes take no travel time and leave all eight message phases available', () => {
  const body = '%%@state Shop running\n%%@state Bank waiting "For payment"\n' + (pay + '\n').repeat(8)
  const view = read(ask + body)
  const [{ timed, settleAt, end }] = view.story.steps
  assert.deepEqual([timed.length, settleAt, end], [9, 5600, 7100])
  assert.deepEqual(timed[0], {
    depart: 0, arrive: 0, transfers: [], states: ['item-1', 'item-2'],
    writes: [['Shop', 'state', 'running', ''], ['Bank', 'state', 'waiting', 'For payment']],
  })
  const { facts, flights } = value(frameAt(view, 0))
  assert.deepEqual([facts.Shop.state, facts.Bank.state, keys(flights)], ['running', 'waiting', ['Shop>Bank']])
  assert.deepEqual(keys(value(frameAt(view, 5599)).flights), ['Shop>Bank#8'])
})

test('sixty automatic steps survive publication up to the last arrival', async () => {
  const diagram = value(await compile(header + (pay + '\n').repeat(60)))
  const played = value(decodeScene(value(encodeScene(diagram))))
  assert.ok(played.story)
  assert.deepEqual([played.story.steps.length, played.story.total], [60, 108000])
  const { step, t, outcomes } = value(outcome(played, 'message-60'))
  assert.deepEqual([step, t, keys(outcomes)], ['message-60', 106900, ['Shop>Bank#60']])
})

const pauses = Array.from({ length: 60 }, (_, i) => '%%@step s' + (i + 1) + ' "Wait" for 15000ms').join('\n')

test('sixty authored steps can reach 900000 ms', async () => {
  const diagram = value(await compile(header + pauses + '\n' + pay))
  const { story } = value(decodeScene(value(encodeScene(diagram))))
  assert.deepEqual([story.steps.length, story.total], [60, 900000])
})

test('the marker has to come before a step even when both precede the first message', () => {
  const input = 'sequenceDiagram\n' + ask + '%%@relay 1\n' + pay
  const result = parse(input)
  assert.equal(result.ok, false)
  assert.deepEqual(result.diagnostics.map((d) => d.code), ['E_SYNTAX'])
  const [{ range, repair }] = result.diagnostics
  assert.equal(range.line, 2)
  assert.match(input.slice(range.start, range.end), /step/)
  assert.match(repair, /relay/i)
})

for (const [name, body, code, line, token, words] of [
  ['an unknown state target', ask + pay + '\n%%@state Bnak done', 'E_REFERENCE', 5, 'Bnak', /Bank/],
  ['an automatic ID on a written step', '%%@step message-1 "Pay"\n' + pay, 'E_SYNTAX', 3, 'message-1', /ID/i],
  ['a 61st step', pauses + '\n%%@step last "Pay"\n' + pay, 'E_LIMIT', 63, /step|last/, /step/i],
  ['a ninth message', ask + (pay + '\n').repeat(9), 'E_LIMIT', 12, /Shop|Pay|->>/, /step|phase|message/i],
  ['too little reading time', '%%@step s "Pay" for 2199ms\n' + pay + '\n' + reply,
    'E_SYNTAX', 3, /step|2199/, /2200/],
  ['a 141-character caption', '%%@step s "' + 'a'.repeat(141) + '"\n' + pay,
    'E_LIMIT', 3, '"' + 'a'.repeat(141) + '"', /140/],
  ['a setting after a step', ask + '%%@summary "Payment"\n' + pay, 'E_SYNTAX', 4, /summary/, /before|first/i],
])
  test(name + ' points at the offending source', () => {
    const input = header + body
    const result = parse(input)
    assert.equal(result.ok, false)
    assert.deepEqual(result.diagnostics.map((d) => d.code), [code])
    const [{ range, message, repair }] = result.diagnostics
    assert.equal(range.line, line)
    const at = input.slice(range.start, range.end)
    if (typeof token === 'string') assert.equal(at, token)
    else assert.match(at, token)
    assert.ok(message && repair)
    assert.match(message + ' ' + repair, words)
  })
