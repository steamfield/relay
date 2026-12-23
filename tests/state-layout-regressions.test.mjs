/** Cases found while laying out state diagrams, that the main tests don't draw. */
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { layout } from 'relay-diagrams/layout'
import { place } from '../dist/layout/place.js'
import { value } from './fixtures.mjs'
import { clear } from './geometry.mjs'

const state = (id) => ({
  id, label: id, subtitle: '', shape: 'round', kind: 'service', group: null, inside: null,
  outside: false, status: false, owners: [], details: [], rows: [],
})
const shapes = { start: 'circle', end: 'circle', choice: 'diamond', fork: 'square', join: 'square' }
const mark = (id, kind) => ({ ...state(id), mark: kind, shape: shapes[kind] })
const link = (from, to, label = '') => ({
  id: from + '>' + to, from, to, label, style: 'solid', weight: 'normal', heavy: false,
})
const group = (id, nodes) => ({ id, label: id, nodes, inside: null })
const machine = (nodes, edges, groups = []) => ({
  type: 'state', path: 'diagram', title: '', summary: '', direction: 'LR', story: null, edges, groups,
  nodes: nodes.map((node) => ({ ...node, group: groups.find((g) => g.nodes.includes(node.id))?.id ?? null })),
})
const states = (count) => Array.from({ length: count }, (_, i) => state('S' + i))

const box = (g, id) => g.boxes.find((b) => b.id === id)
const route = (g, id) => g.routes.find((r) => r.key === id)

for (const width of [1088, 328])
  test(`twelve links into one end keep it 18 px across and meet it at its tips at ${width} px`, async () => {
    const parts = states(12)
    const view = machine([...parts, mark('done', 'end')], parts.map(({ id }) => link(id, 'done')))
    const g = value(await layout(view, width))
    const { x, y, w, h } = box(g, 'done')
    assert.deepEqual([w, h], [18, 18])
    const tips = [[x, y + 9], [x + 18, y + 9], [x + 9, y], [x + 9, y + 18]].map(String)
    for (const { key, points } of g.routes)
      assert.ok(tips.includes(String([points.at(-1).x, points.at(-1).y])), key + ' misses the tips')
    if (width === 1088) assert.ok(parts.every(({ id }) => box(g, id).x + 84 < x), 'the drawing turned')
  })

test('a split with a way back to itself reaches 20 px past its first and last link', async () => {
  const view = machine(
    [state('Paid'), mark('split', 'fork'), state('Pack'), state('Bill')],
    [link('Paid', 'split'), link('split', 'Pack'), link('split', 'Bill'), link('split', 'split')],
  )
  const g = value(await layout(view, 1088))
  clear(view, g)
  const { y, h } = box(g, 'split')
  const meets = g.routes.flatMap(({ points }, i) => {
    const { from, to } = view.edges[i]
    return [...(from === 'split' ? [points[0].y] : []), ...(to === 'split' ? [points.at(-1).y] : [])]
  })
  assert.deepEqual([y, y + h], [Math.min(...meets) - 20, Math.max(...meets) + 20])
})

test('a link back to its own state turns above it, and the drawing still reads across', async () => {
  const view = machine(states(3), [link('S0', 'S1', 'go'), link('S1', 'S1', 'retry'), link('S1', 'S2')])
  const g = value(await layout(view, 1088))
  clear(view, g)
  const [first, second, third] = g.boxes
  assert.ok(first.x + first.w < second.x && second.x + second.w < third.x, 'the drawing turned')
  assert.equal(second.h, 52)
  assert.ok(route(g, 'S1>S1').points.every(({ y }) => y <= second.y), 'the link leaves the top')
})

test('a phone starts at the start of a machine that has a way back, whatever order its states are written in', async () => {
  const view = machine(
    [state('Shipped'), state('Paid'), state('Placed'), mark('start', 'start')],
    [link('Paid', 'Shipped'), link('Shipped', 'Placed', 'again'), link('start', 'Placed'), link('Placed', 'Paid')],
  )
  const g = value(await layout(view, 328))
  clear(view, g)
  const down = g.boxes.toSorted((a, b) => a.y - b.y).map(({ id }) => id)
  assert.deepEqual(down, ['start', 'Placed', 'Paid', 'Shipped'])
})

test('a wide page falls back to one column when text beside a composite state has no other room', async () => {
  const long = 'the customer cancels before it ships'
  const view = machine(
    [state('Placed'), state('Paid'), state('Packed')],
    [link('Order', 'Paid', long), link('Placed', 'Order', long)],
    [group('Order', ['Placed', 'Paid', 'Packed'])],
  )
  const g = value(await layout(view, 1088))
  clear(view, g)
  assert.equal(new Set(g.boxes.map(({ x, w }) => x + w / 2)).size, 1)
})

test('a phone splits link text between two states over lines that fit the column', async () => {
  const view = machine(states(2), [link('S0', 'S1', 'please retry the payment once more')])
  const g = value(await layout(view, 328))
  assert.deepEqual(route(g, 'S0>S1').label.lines, ['please retry the', 'payment once', 'more'])
})

test('a machine written left to right says what width it needs, and reads across there', async () => {
  const parts = states(4)
  const view = machine(parts, [link('S0', 'S1', 'card approved'), link('S1', 'S2', 'in stock'), link('S2', 'S3')])
  const { fit: explain } = value(await place(view, 500))
  const fit = await explain()
  assert.equal(fit.kind, 'turned')
  const g = value(await layout(view, fit.needs))
  assert.equal(g.width, fit.needs)
  assert.ok(box(g, 'S1').x > box(g, 'S0').x + 84)
  // Mermaid's own direction, when the author wrote none.
  const { fit: explainFree } = value(await place({ ...view, direction: 'TB', anyDirection: true }, 500))
  assert.deepEqual(await explainFree(), { kind: 'fits' })
})

for (const [what, view] of [
  ['a flowchart with a mark', { ...machine([mark('start', 'start')], []), type: undefined }],
  ['a mark in the shape of another', machine([{ ...mark('start', 'start'), shape: 'diamond' }], [])],
  ['a mark with a subtitle', machine([{ ...mark('start', 'start'), subtitle: 'now' }], [])],
  ['21 marks', machine(Array.from({ length: 21 }, (_, i) => mark('m' + i, 'end')), [])],
])
  test('layout refuses ' + what, async () => {
    const result = await layout(view, 1088)
    assert.equal(result.ok, false)
    assert.equal(result.diagnostics[0].code, 'E_LAYOUT')
  })

test('30 states and 20 marks are drawn together', async () => {
  const marks = Array.from({ length: 20 }, (_, i) => mark('m' + i, 'end'))
  const view = machine([...states(30), ...marks], marks.map(({ id }, i) => link('S' + i, id)))
  clear(view, value(await layout(view, 1088)))
})

for (const [what, inner, from, to] of [
  ['into a fork that nothing else leaves', [], 'Pack', 'bar'],
  ['into a fork', [['bar', 'a']], 'Pack', 'bar'],
  ['out of a join', [['a', 'bar']], 'bar', 'Pack'],
])
  for (const direction of ['LR', 'TB'])
    test(`a link from a group ${what} inside it ends on the bar, going ${direction}`, async () => {
      const kind = to === 'Pack' ? 'join' : 'fork'
      const links = [...inner.map(([a, b]) => link(a, b)), link(from, to)]
      const view = { ...machine([mark('bar', kind), state('a')], links, [group('Pack', ['bar', 'a'])]), direction }
      for (const width of [1088, 328]) {
        const g = value(await layout(view, width))
        const { x, y, w, h } = box(g, 'bar')
        const end = route(g, from + '>' + to).points.at(to === 'Pack' ? 0 : -1)
        const [beside, within] = [end.x === x || end.x === x + w, end.x >= x && end.x <= x + w]
        assert.ok(within && end.y >= y && end.y <= y + h && (beside || end.y === y || end.y === y + h), width + ' px')
      }
    })

test('a state beside a choice can lead back up on a phone', async () => {
  const parts = [state('A'), mark('c', 'choice'), state('B'), state('C')]
  const view = machine(parts, [link('A', 'c'), link('c', 'B'), link('c', 'C'), link('C', 'A')])
  for (const width of [328, 288]) {
    const g = value(await layout(view, width))
    clear(view, g)
    assert.ok(g.width <= 328, width + ' px gave ' + g.width)
  }
  const g = value(await layout(view, 328))
  assert.ok(box(g, 'C').x > box(g, 'B').x + box(g, 'B').w)
})

test('a long word on a link that runs down stays inside a phone drawing', async () => {
  const g = value(await layout(machine(states(2), [link('S0', 'S1', 'W'.repeat(80))]), 328))
  const { x, lines } = route(g, 'S0>S1').label
  // A bold W at 12 px is at least 11 px wide.
  assert.ok(x - (Math.max(...lines.map((line) => line.length)) * 11) / 2 >= 0)
})

test('a chain where every state can go back to the first is drawn in time', async () => {
  const parts = states(30)
  const next = parts.slice(1).flatMap(({ id }, i) => [link('S' + i, id, 'go'), link(id, 'S0', 'retry')])
  next.splice(1, 1)
  const view = machine(parts, next)
  const start = process.cpuUsage()
  for (const width of [1088, 328]) value(await layout(view, width))
  const { user, system } = process.cpuUsage(start)
  assert.ok(user + system <= 3_000_000, (user + system) / 1000 + ' ms CPU')
})

const ahead = {
  LR: (a, b) => a.x + a.w < b.x, RL: (a, b) => b.x + b.w < a.x,
  TB: (a, b) => a.y + a.h < b.y, BT: (a, b) => b.y + b.h < a.y,
}
for (const [direction, leads] of Object.entries(ahead))
  test(`a link into a composite state reads ${direction} beside a state that nothing leads to`, async () => {
    const view = { ...machine([state('B'), state('A'), state('C')], [link('C', 'A')], [group('G', ['B', 'A'])]), direction }
    const g = value(await layout(view, 1088))
    assert.ok(leads(box(g, 'C'), box(g, 'A')))
    assert.equal(route(g, 'C>A').points.length, 2)
  })

test('a state that leads into a composite state stands above it on a phone', async () => {
  const view = machine([state('B'), state('A'), state('C')], [link('C', 'A')], [group('G', ['B', 'A'])])
  const g = value(await layout(view, 328))
  assert.ok(ahead.TB(box(g, 'C'), g.groups[0]))
})
