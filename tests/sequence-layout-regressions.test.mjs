/** Cases found while building sequence placement: words that split, loops at the edge and what layout refuses. */
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { layout } from '@steamfield/relay/layout'
import { value } from './fixtures.mjs'
import { view } from './sequence-fixtures.mjs'

const part = (label, more = {}) => ({ ...view.nodes[0], label, ...more })

function conversation(parts, messages = []) {
  const nodes = parts.map((node, i) => ({ ...node, id: 'p' + i }))
  const edges = messages.map(([from, to, label], i) => {
    return { ...view.edges[0], id: 'm' + i, from: 'p' + from, to: 'p' + to, label }
  })
  return { ...view, nodes, edges, sequence: { items: edges.map(({ id }) => ({ type: 'message', key: id })) } }
}

const draw = async (input, width) => value(await layout(input, width))
const small = (label) => part(label, { kind: 'worker' })

test('one long word gets a wider name so that seven still fit an article', async () => {
  const parts = ['Shop', 'Orders', 'Billing', 'Notifications', 'Print', 'Audit', 'Bank'].map(small)
  const g = await draw(conversation(parts), 1088)
  assert.ok(g.width <= 1088)
  assert.deepEqual(g.boxes[3].lines, ['Notifications'])
  const widths = g.boxes.map((box) => box.w)
  assert.ok(widths[3] > widths[0])
  assert.equal(new Set(widths.toSpliced(3, 1)).size, 1)
  for (const [i, box] of g.boxes.slice(1).entries()) assert.ok(box.x - g.boxes[i].x - g.boxes[i].w >= 16)
})

for (const count of [3, 5, 7]) {
  test(`with ${count} names a phone keeps "Notifications" whole`, async () => {
    const parts = [small('Notifications'), ...Array.from({ length: count - 1 }, (_, i) => part('Shop ' + i))]
    const [box] = (await draw(conversation(parts), 328)).boxes
    assert.deepEqual(box.lines, ['Notifications'])
    assert.equal(box.titleY, 36)
  })
}

test('text below the lid of a cylinder stays inside the same row of names', async () => {
  const input = conversation([part('Shop'), part('Orders', { shape: 'cylinder' })])
  const names = async (width) => (await draw(input, width)).boxes.map(({ h, titleY }) => [h, titleY])
  assert.deepEqual(await names(1088), [[48, 29], [48, 34]])
  assert.deepEqual(await names(328), [[46, 28], [46, 32]])
})

test('a loop on the last line of a phone has its text above it, inside the drawing', async () => {
  const parts = ['Checkout', 'Payments', 'Bank'].map((label) => part(label))
  const g = await draw(conversation(parts, [[2, 2, 'Check the balance'], [2, 1, 'Paid']]), 328)
  const [loop, paid] = g.routes
  assert.equal(g.width, 328)
  assert.deepEqual(loop.points, [{ x: 273, y: 106 }, { x: 303, y: 106 }, { x: 303, y: 128 }, { x: 273, y: 128 }])
  assert.equal(loop.label.y, 96)
  // Seventeen letters are about 110 px wide.
  assert.ok(loop.label.x + 55 <= 328)
  assert.equal(paid.points[0].y, 174)
})

test('text beside a loop wraps around the middle of the loop and moves the next row down', async () => {
  const parts = ['Checkout', 'Payments'].map((label) => part(label))
  const g = await draw(conversation(parts, [[0, 0, 'Check\nthe total'], [0, 1, 'Pay']]), 1088)
  const [loop, pay] = g.routes
  assert.deepEqual([loop.points[0].y, loop.points.at(-1).y], [120, 142])
  assert.equal(loop.label.y, 127)
  assert.deepEqual(loop.label.lines, ['Check', 'the total'])
  assert.equal(pay.points[0].y, 200)
})

test('wrapped messages between twelve names keep to five lines and split no ordinary word', async () => {
  const parts = Array.from({ length: 12 }, (_, i) => part('Shop ' + i))
  const long = 'Send the confirmation to everyone waiting for a notification about their delivery'.slice(0, 80)
  const g = await draw(conversation(parts, [[4, 5, long], [11, 11, 'Close the till']]), 1088)
  for (const [i, text] of [long, 'Close the till'].entries()) {
    const lines = g.routes[i].label.lines ?? [text]
    assert.ok(lines.length <= 5)
    assert.equal(lines.join(' '), text)
  }
})

const pay = conversation([part('Shop'), part('Bank')], [[0, 1, 'Pay']])
test('a sequence can have a person and an arrow with half a head', async () => {
  const input = structuredClone(pay)
  input.nodes[0].kind = 'person'
  input.edges[0].ends = { from: 'half-bottom', to: 'half-top' }
  assert.equal((await draw(input, 1088)).routes.length, 1)
})

const { type: _, ...untyped } = pay
const { sequence, ...flowchart } = untyped
for (const [problem, input] of [
  ['a flowchart with messages in it', untyped],
  ['a person in a flowchart', { ...flowchart, nodes: [{ ...pay.nodes[0], kind: 'person' }, pay.nodes[1]] }],
  ['a message listed twice', { ...pay, sequence: { items: [...sequence.items, ...sequence.items] } }],
  ['a message left out', { ...pay, sequence: { items: [] } }],
]) {
  test(`layout refuses ${problem}`, async () => {
    const result = await layout(input, 1088)
    assert.deepEqual(result.diagnostics?.map((d) => [d.code, d.cause]), [['E_LAYOUT', undefined]])
  })
}

const six = ['A', 'B', 'C', 'D', 'E', 'International merchant payment reconciliation service'].map((name) => part(name))

test('a long name under a scrolling message wraps inside the drawing', async () => {
  const input = conversation(six, [[3, 5, 'Charge'], [5, 3, 'Paid']])
  const g = await draw(input, 328)
  const [there, back] = g.sequence.far
  assert.deepEqual([there.lines[0].slice(0, 3), back.lines[0].slice(0, 5)], ['to ', 'from '])
  assert.ok(there.lines.length > 1)
  assert.equal(there.lines.join(' '), 'to ' + six[5].label)
  // The next message starts below all of it.
  assert.ok(g.routes[1].label.y - 13 >= there.y + 16 * (there.lines.length - 1))
})

test('an arrow drawn backwards says it comes from the far end', async () => {
  const input = conversation(six, [[0, 5, 'Response'], [5, 0, 'Request']])
  for (const edge of input.edges) edge.ends = { from: 'half-top', to: 'none' }
  const { far } = (await draw(input, 328)).sequence
  assert.deepEqual(far.map(({ lines }) => lines[0].split(' ')[0]), ['from', 'to'])
})

test('breaks an author wrote do not stop a long line from wrapping', async () => {
  const input = conversation([part('Shop'), part('Bank')], [[0, 1, 'W'.repeat(70) + '\n2\n3\n4\n5\n6']])
  assert.ok((await draw(input, 720)).width <= 720)
})

for (const width of [NaN, 0, 328.5, 3000])
  test('a sequence is not placed in a column of ' + width + ' px', async () => {
    const [{ code, message }] = (await layout(conversation([part('Shop')]), width)).diagnostics
    assert.equal(code, 'E_LAYOUT')
    assert.match(message, /width/)
  })

test('five names still fit a phone when one opens a sequence with ten messages', async () => {
  const opens = part('A', { inside: { type: 'sequence', count: 10 } })
  const input = conversation([opens, part('B'), part('C'), part('D'), part('E')])
  const { width, sequence, boxes } = await draw(input, 328)
  assert.deepEqual([width, sequence.names, boxes[0].w], [328, 'staggered', 108])
  assert.ok(boxes.every(({ x, w }) => x >= 0 && x + w <= 323))
  for (const [i, box] of boxes.slice(2).entries()) assert.ok(box.x > boxes[i].x + boxes[i].w)
})
