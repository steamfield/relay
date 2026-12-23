/** Room for sequence marks at the edges of a drawing or frame. */
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { layout } from 'relay-diagrams/layout'
import { value } from './fixtures.mjs'
import { view } from './sequence-fixtures.mjs'

test('a scrolling message reaches the bar above the words that name its far end', async () => {
  const input = structuredClone(view)
  for (const id of ['print', 'mail', 'audit']) input.nodes.push({ ...input.nodes[0], id, label: id })
  input.edges[0].to = 'bank'
  input.sequence.items.splice(1, 0, { type: 'busy', key: 'item-1', part: 'bank', on: true })
  const { routes, sequence } = value(await layout(input, 328))
  const [bar] = sequence.bars
  assert.deepEqual(routes[0].points[1], { x: bar.x, y: bar.y })
  assert.ok(sequence.far[0].y > bar.y)
})

test('a new name in the last phone column stays inside its branch', async () => {
  const input = structuredClone(view)
  const messages = input.sequence.items.splice(1)
  const create = { type: 'create', key: 'item-3', part: 'bank' }
  input.sequence.items.push({
    type: 'block', key: 'item-1', kind: 'opt',
    branches: [{ key: 'item-2', text: 'Pay by card', items: [create, ...messages] }],
  })
  const { boxes, sequence } = value(await layout(input, 328))
  const [frame] = sequence.frames
  assert.ok(boxes[2].x + boxes[2].w <= frame.x + frame.w)
})

test('a warning about a message after destroy still leaves that message attached to its line', async () => {
  const input = structuredClone(view)
  input.sequence.items.splice(2, 0, { type: 'end', key: 'item-1', part: 'bank' })
  const { sequence } = value(await layout(input, 1088))
  assert.equal(sequence.lines[2].bottom, 320)
  assert.equal(sequence.lines[2].ended.y, 324)
})

test('a single participant leaves room for a parallel heading four blocks deep', async () => {
  let items = []
  for (let i = 0; i < 4; i++) {
    const branches = [{ key: 'branch-' + i, text: 'An example', items }]
    items = [{ type: 'block', key: 'block-' + i, kind: 'par', branches }]
  }
  const input = { ...view, nodes: [view.nodes[0]], edges: [], sequence: { items } }
  const { sequence } = value(await layout(input, 1088))
  assert.equal(sequence.frames[3].heading.lines.join(' '), 'An example')
})

test('a note beside the last line wraps inside a narrow article and its frame', async () => {
  const note = {
    type: 'note', key: 'item-3', side: 'right', parts: ['bank'], text: 'Keep a copy of the receipt',
  }
  const branches = [{ key: 'item-2', text: 'Paid', items: [note] }]
  const items = [{ type: 'block', key: 'item-1', kind: 'opt', branches }]
  const input = { ...view, edges: [], sequence: { items } }
  const { sequence } = value(await layout(input, 720))
  const [frame] = sequence.frames
  const [paper] = sequence.notes
  assert.ok(paper.x > sequence.lines[2].x)
  assert.ok(paper.x >= frame.x && paper.x + paper.w <= frame.x + frame.w)
  assert.equal(paper.lines.join(' '), 'Keep a copy of the receipt')
})

test('text beside a loop on the last line clears the right edge of its frame', async () => {
  const edge = { ...view.edges[0], from: 'bank', to: 'bank', label: 'WWWWWWWW' }
  const branches = [{ key: 'item-2', text: '', items: [{ type: 'message', key: edge.id }] }]
  const block = { type: 'block', key: 'item-1', kind: 'opt', branches }
  const { routes, sequence } = value(await layout({ ...view, edges: [edge], sequence: { items: [block] } }, 1088))
  const [frame] = sequence.frames
  const { label } = routes[0]
  const longest = Math.max(...(label.lines ?? [edge.label]).map((line) => line.length))
  assert.ok(label.x + 7 * longest <= frame.x + frame.w)
})
