/** Place a story from its view, and check the marks a published drawing promises the player. */
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { test } from 'node:test'
import { layout } from '@steamfield/relay/layout'
import { validateScene } from '@steamfield/relay/payload'
import { value } from './fixtures.mjs'
import { automaticScene, scene, view } from './sequence-play-fixtures.mjs'

const draw = async (input, width = 328) => value(await layout(input, width))
const waiting = 'Waiting · For the bank’s answer'

test('only the wide name that reports a state grows, and the first message clears it', async () => {
  const { boxes, sequence, routes } = await draw(view, 1088)
  assert.deepEqual(boxes.map(({ h, titleY }) => [h, titleY]), [[48, 29], [72, 29], [48, 29]])
  assert.deepEqual(sequence.lines.map(({ top }) => top), [62, 86, 62])
  assert.equal(routes[0].points[0].y, 144)
  assert.deepEqual(sequence.rows, [])
})

test('the phone reserves no space for a state in the small names', async () => {
  const { boxes, sequence, routes } = await draw(view)
  assert.deepEqual(boxes.map(({ h }) => h), [46, 46, 46])
  assert.deepEqual(sequence.lines.map(({ top }) => top), [48, 48, 48])
  assert.equal(routes[0].points[0].y, 106)
})

for (const [width, center, first, second, frames, height] of [
  [1088, 360, 206, 390, [[256, 182], [458, 92]], 582],
  [328, 163, 164, 340, [[214, 174], [408, 88]], 528],
]) {
  test('states sit on their line 12 px below delivery and reserve 40 px each at ' + width, async () => {
    const g = await draw(view, width)
    const labels = g.sequence.states.map(({ id, x, y, w, h, lines }) => [id, x + w / 2, y, h, lines])
    assert.deepEqual(labels, [
      ['item-4', center, first, 26, [waiting]],
      ['item-5', center, second, 26, ['Done']],
    ])
    assert.equal(first - g.routes[1].points.at(-1).y, 12)
    assert.equal(second - g.routes[3].points.at(-1).y, 12)
    assert.deepEqual(g.sequence.frames.map(({ y, h }) => [y, h]), frames)
    assert.equal(g.height, height)
  })
}

test('a label holds its words in the widest system font', async () => {
  const advances = JSON.parse(readFileSync('src/layout/advances.json', 'utf8'))
  const wide = (words, weight) => [...words].reduce((sum, c) => sum + advances[weight][c.codePointAt(0)] * 13 / 1000, 0)
  for (const width of [1088, 328]) {
    const label = (await draw(view, width)).sequence.states[0]
    const [state, detail] = [waiting.slice(0, 7), waiting.slice(7)]
    // The words start after the 26 px of the icon.
    assert.ok(label.w >= 26 + wide(state, 600) + wide(detail, 400), 'at ' + width + ': ' + label.w)
  }
})

test('a taller participant pushes messages, labels and phone rows down together', async () => {
  const input = structuredClone(view)
  input.nodes[0].label = 'Checkout\nfor new\ncustomers'
  const { boxes, routes, sequence } = await draw(input)
  const bottom = boxes[0].y + boxes[0].h
  assert.ok(bottom > 48)
  assert.equal(routes[0].points[0].y - bottom, 58)
  assert.equal(sequence.states[0].y - bottom, 116)
  assert.equal(sequence.rows[0].top - bottom, 16)
})

function addWait(input, part, detail) {
  input.nodes.find((node) => node.id === part).status = true
  const state = { type: 'state', key: 'item-5', part, state: 'waiting', detail }
  const block = input.sequence.items.at(-1)
  block.branches[0].items.at(-1).key = 'item-6'
  input.sequence.items.splice(3, 0, state)
  const [charge, answer] = input.story.steps
  charge.timed[1].states.push('item-5')
  charge.timed[1].writes.push([part, 'state', 'waiting', detail])
  answer.checkpoint[part] = { state: 'waiting', detail, owner: null }
  answer.timed[1].states = ['item-6']
}

test('neighboring waits get separate rows 32 px apart even when their words would collide', async () => {
  const input = structuredClone(view)
  addWait(input, 'checkout', 'For a receipt')
  const { states, frames, rows } = (await draw(input)).sequence
  const [first, next] = states
  assert.deepEqual([first.y, next.y, frames[0].y], [164, 196, 246])
  assert.deepEqual(next.lines, ['Checkout waiting · For a receipt'])
  assert.ok(next.x >= 0 && next.x + next.w <= 328)
  assert.deepEqual(rows[0], { step: 'charge', top: 64, bottom: 242 })
})

test('a 40-character reason at the right edge wraps with its name inside the phone', async () => {
  const input = structuredClone(view)
  const reason = 'For the bank to confirm the card payment'
  addWait(input, 'bank', reason)
  const { sequence, width } = await draw(input)
  const label = sequence.states[1]
  assert.equal(width, 328)
  assert.ok(label.x >= 0 && label.x + label.w <= 328)
  assert.ok(label.lines.length > 1 && label.h > 26)
  assert.equal(label.lines.join(' '), 'Card provider waiting · For the bank to confirm the card payment')
  assert.equal(sequence.rows[0].bottom, label.y + label.h + 20)
  assert.ok(label.y + label.h < sequence.frames[0].y)
})

for (const width of [328, 1088]) {
  test('a state on a newly created participant clears its name at ' + width, async () => {
    const input = structuredClone(view)
    input.sequence.items.unshift({ type: 'create', key: 'item-7', part: 'payments' })
    const [pay, charge] = input.story.steps[0].timed
    pay.writes = charge.writes
    pay.states = charge.states
    charge.writes = []
    delete charge.states
    const [wait] = input.sequence.items.splice(3, 1)
    input.sequence.items.splice(2, 0, wait)
    const { boxes, sequence, routes } = await draw(input, width)
    const name = boxes[1]
    const label = sequence.states[0]
    assert.ok(name.y > boxes[0].y)
    assert.ok(label.y > name.y + name.h)
    assert.ok(label.y + label.h < routes[1].label.y)
    assert.deepEqual(label.lines, [waiting])
  })
}

test('a phone includes the first outline on entry and the last untaken branch on exit', async () => {
  const input = structuredClone(view)
  const edge = { ...input.edges[0], id: 'checkout>payments#2', label: 'Confirm' }
  input.edges.push(edge)
  input.sequence.items.push({ type: 'message', key: edge.id })
  const transfer = { ...input.story.steps[0].timed[0].transfers[0], key: edge.id }
  input.story.steps.push({
    id: 'confirm', caption: 'Confirm', start: 6400, settleAt: 7100, end: 9600,
    checkpoint: { ...input.story.steps[1].checkpoint, payments: { state: 'done', detail: '', owner: null } },
    timed: [{ depart: 6400, arrive: 7100, transfers: [transfer], writes: [] }],
  })
  input.story.total = 9600
  const { sequence, height } = await draw(input)
  assert.deepEqual(sequence.rows, [
    { step: 'charge', top: 64, bottom: 210 },
    { step: 'answer', top: 194, bottom: 516 },
    { step: 'confirm', top: 506, bottom: 574 },
  ])
  assert.equal(height, 574)
})

test('a step with only a state leaves the preceding arrow out and the state out of the preceding step', async () => {
  const input = structuredClone(view)
  const [charge, answer] = input.story.steps
  const last = charge.timed[1]
  const wait = { ...last, depart: 3200, arrive: 3200, transfers: [] }
  last.writes = []
  delete last.states
  input.story.steps.splice(1, 0, {
    id: 'wait', caption: 'Wait', start: 3200, settleAt: 3200, end: 6400,
    timed: [wait], checkpoint: charge.checkpoint,
  })
  answer.start = 6400
  answer.settleAt = 7800
  answer.end = input.story.total = 9600
  for (const phase of answer.timed) {
    phase.depart += 3200
    phase.arrive += 3200
  }
  assert.deepEqual((await draw(input)).sequence.rows, [
    { step: 'charge', top: 64, bottom: 163 },
    { step: 'wait', top: 158, bottom: 210 },
    { step: 'answer', top: 194, bottom: 528 },
  ])
})

function messages(count) {
  const { nodes, edges, story, sequence } = automaticScene(count)
  return { ...view, nodes, edges, story, sequence }
}

// A margin of 20 px would start at 110 and show the tip of the arrow at 106.
test('automatic steps frame their own words and line, with the last reaching the foot', async () => {
  const { sequence, height } = await draw(messages(3))
  assert.equal(height, 224)
  assert.deepEqual(sequence.rows, [
    { step: 'message-1', top: 64, bottom: 126 },
    { step: 'message-2', top: 112, bottom: 172 },
    { step: 'message-3', top: 158, bottom: 224 },
  ])
})

test('a pause borrows the preceding rows, or the following ones before the first message', async () => {
  const input = messages(2)
  const [first, second] = input.story.steps
  const pause = (id) => ({
    id, caption: 'Pause', checkpoint: first.checkpoint, timed: [{ transfers: [], writes: [] }],
  })
  first.id = 'ask'
  second.id = 'reply'
  delete input.story.automatic
  input.story.steps = [pause('before'), first, pause('between'), second]
  for (const [i, step] of input.story.steps.entries()) {
    step.start = step.timed[0].depart = i * 3200
    step.settleAt = step.timed[0].arrive = step.start + (step.timed[0].transfers.length ? 700 : 0)
    step.end = step.start + 3200
  }
  input.story.poster = 0
  input.story.total = 12800
  assert.deepEqual((await draw(input)).sequence.rows, [
    { step: 'before', top: 64, bottom: 126 },
    { step: 'ask', top: 64, bottom: 126 },
    { step: 'between', top: 64, bottom: 126 },
    { step: 'reply', top: 112, bottom: 178 },
  ])
})

for (const [problem, change] of [
  ['another reason', ({ wide }) => { wide.states[0].lines = ['Waiting · For a different bank'] }],
  ['the wrong state', ({ compact }) => { compact.states[1].lines = ['Failed'] }],
  ['another participant', ({ compact }) => {
    compact.states[0].lines = ['Checkout waiting · For the bank’s answer']
  }],
  ['a crop over the pinned names', ({ compact }) => { compact.rows[1].top = 0 }],
  ['a crop missing its messages', ({ compact }) => {
    Object.assign(compact.rows[0], { top: 400, bottom: 420 })
  }],
  ['a crop missing the first message label', ({ compact }) => { compact.rows[0].top = 100 }],
  ['a crop clipping a state label', ({ compact }) => { compact.rows[0].bottom = 189 }],
  ['phone rows in the wrong order', ({ compact }) => compact.rows.reverse()],
  ['one missing phone row', ({ compact }) => compact.rows.pop()],
  ['no phone rows', ({ compact }) => { compact.rows = [] }],
  ['a repeated phone row', ({ compact }) => compact.rows.push({ ...compact.rows[0] })],
  ['a phone row in the wide drawing', ({ wide, compact }) => wide.rows.push(compact.rows[0])],
]) {
  test('published geometry refuses ' + problem, () => {
    value(validateScene(scene))
    const copy = structuredClone(scene)
    const { wide, compact } = copy.layouts
    change({ wide: wide.sequence, compact: compact.sequence })
    const result = validateScene(copy)
    assert.equal(result.ok, false)
    assert.deepEqual(result.diagnostics.map((d) => d.code), ['E_PAYLOAD'])
    assert.equal(result.diagnostics[0].cause, undefined)
  })
}

test('published geometry refuses a crop that cuts off half an arrowhead', () => {
  const input = automaticScene(2)
  input.layouts.compact.sequence.rows[0].bottom = 106
  const result = validateScene(input)
  assert.equal(result.ok, false)
  assert.equal(result.diagnostics[0].code, 'E_PAYLOAD')
})
