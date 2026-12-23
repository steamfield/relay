/** Several links between the same two parts, and links from a part back to itself. */
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { prepare } from 'relay-diagrams'
import { layout } from 'relay-diagrams/layout'
import { parse } from 'relay-diagrams/source'
import { value } from './fixtures.mjs'
import { clear } from './geometry.mjs'

/** A view of these parts with links written as [from, to, label]. The parser has its own tests. */
function view(parts, links, direction = 'LR') {
  const base = structuredClone(value(parse('flowchart ' + direction + '\n' + parts)))
  const counts = new Map()
  base.edges = links.map(([from, to, label = '']) => {
    const pair = from + '>' + to
    const count = (counts.get(pair) ?? 0) + 1
    counts.set(pair, count)
    const id = count > 1 ? pair + '#' + count : pair
    return { id, from, to, label, style: 'solid', weight: 'normal', heavy: false }
  })
  return base
}

const lengths = (route) =>
  route.points.slice(1).map((b, i) => ({ a: route.points[i], b }))
/** Whether a line comes within `gap` of an area. */
const touches = ({ a, b }, area, gap) =>
  Math.min(a.x, b.x) < area.x + area.w + gap &&
  Math.max(a.x, b.x) > area.x - gap &&
  Math.min(a.y, b.y) < area.y + area.h + gap &&
  Math.max(a.y, b.y) > area.y - gap

/** Labels are drawn 13px high, and no letter used here is narrower than 5px. */
function labelsClear(drawn, g) {
  const labels = g.routes.flatMap(({ key, label }, i) => {
    const w = drawn.edges[i].label.length * 5
    return label ? [{ key, x: label.x - w / 2, y: label.y - 11, w, h: 13 }] : []
  })
  for (const [i, area] of labels.entries()) {
    for (const route of g.routes)
      for (const line of lengths(route)) assert.ok(!touches(line, area, 2), route.key + ' crosses the text on ' + area.key)
    for (const other of [...g.boxes, ...labels.slice(i + 1)])
      assert.ok(
        area.x + area.w <= other.x || other.x + other.w <= area.x || area.y + area.h <= other.y || other.y + other.h <= area.y,
        area.key + ' has text over ' + (other.key ?? other.id),
      )
  }
}

/** Which side of its box a port is on. A decision's ports are on its outline, so it's judged from the center. */
function side(box, p) {
  const dx = (p.x - box.x - box.w / 2) / box.w
  const dy = (p.y - box.y - box.h / 2) / box.h
  return Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? 'right' : 'left') : dy > 0 ? 'bottom' : 'top'
}

function loopsBesideTheirPart(drawn, g) {
  for (const [i, { from, to }] of drawn.edges.entries()) {
    if (from !== to) continue
    const { points, key } = g.routes[i]
    const box = g.boxes.find(({ id }) => id === from)
    assert.equal(side(box, points[0]), side(box, points.at(-1)), key + ' wraps around its part')
    for (const line of lengths(g.routes[i]).slice(1, -1))
      assert.ok(!touches(line, box, 0), key + ' crosses its own part')
  }
}

const drawings = {
  'three links between neighbors': view('a[Shop] --> b[Bank]', [
    ['a', 'b'],
    ['a', 'b'],
    ['a', 'b'],
  ]),
  'three links with text': view('a[Shop] --> b[Bank]', [
    ['a', 'b', 'charge'],
    ['a', 'b', 'refund'],
    ['a', 'b', 'check'],
  ]),
  'three links with text inside a group': view('subgraph money[Money]\na[Shop] --> b[Bank]\nend\nb --> c[Ledger]', [
    ['a', 'b', 'charge'],
    ['a', 'b', 'refund'],
    ['a', 'b', 'check'],
    ['b', 'c'],
  ]),
  'two links each way': view('a[Shop] --> b[Bank]', [
    ['a', 'b'],
    ['b', 'a'],
    ['a', 'b'],
    ['b', 'a'],
  ]),
  'a part alone with a loop': view('a[Retry queue]', [['a', 'a']]),
  'a loop with text between two links': view('a[Shop] --> b[Queue] --> c[Bank]', [
    ['a', 'b'],
    ['b', 'b', 'retry'],
    ['b', 'c'],
  ]),
  'two loops on one part': view('a[Shop] --> b[Queue]', [
    ['a', 'b'],
    ['b', 'b', 'retry'],
    ['b', 'b', 'clean up'],
  ]),
  'a loop on a decision': view('a[Shop] --> b{Paid?} --> c[Bank]', [
    ['a', 'b'],
    ['b', 'b', 'wait'],
    ['b', 'c', 'yes'],
  ]),
  'a loop on a store in a group': view('subgraph data[Data]\ns[(Orders)] --> t[(Archive)]\nend\na[Shop] --> s', [
    ['a', 's'],
    ['s', 's'],
    ['s', 't'],
  ]),
}

for (const [name, drawn] of Object.entries(drawings))
  for (const width of [1088, 720, 328])
    test(name + ' draws clear at ' + width, async () => {
      const g = value(await layout(drawn, width))
      assert.equal(g.width, width)
      clear(drawn, g)
      labelsClear(drawn, g)
      loopsBesideTheirPart(drawn, g)
    })

for (const direction of ['RL', 'TB', 'BT'])
  test('repeated links and a loop keep the direction ' + direction, async () => {
    const drawn = view('a[Shop] --> b[Bank]', [['a', 'b'], ['a', 'b'], ['b', 'b']], direction)
    for (const width of [1088, 328]) {
      const g = value(await layout(drawn, width))
      clear(drawn, g)
      loopsBesideTheirPart(drawn, g)
    }
  })

test('a loop does not cost the rest of a phone drawing its branches', async () => {
  const parts = 'a[Browser] --> b[Orders API]\nb --> c[Order store]\nb --> d[Payment service]'
  const links = [['a', 'b'], ['b', 'c'], ['b', 'd']]
  const g = value(await layout(view(parts, [...links, ['a', 'a']], 'TB'), 328))
  const [store, payment] = ['c', 'd'].map((id) => g.boxes.find((box) => box.id === id))
  assert.ok(store.x + store.w < payment.x || payment.x + payment.w < store.x)
})

test('a send on a loop runs forward along it, with its message beside the loop', async () => {
  const drawn = structuredClone(
    value(parse('flowchart LR\na[Shop] --> b[Queue]\n%%@relay 1\n%%@step again "Again"\n%%@send a -> b "Retry"')),
  )
  drawn.edges.push({ ...drawn.edges[0], id: 'b>b', from: 'b', to: 'b' })
  Object.assign(drawn.story.steps[0].timed[0].transfers[0], { from: 'b', to: 'b', key: 'b>b', reverse: false })
  const scene = value(await prepare(drawn))
  assert.deepEqual(scene.focus[0].routes, ['b>b'])
  for (const { routes } of Object.values(scene.layouts))
    assert.deepEqual(
      routes.map(({ key, messages = [] }) => [key, messages.map(({ step }) => step)]),
      [['a>b', []], ['b>b', ['again']]],
    )
})
