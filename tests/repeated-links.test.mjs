/** Several links between the same two parts, and links from a part back to itself. */
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { prepare } from '@steamfield/relay'
import { layout } from '@steamfield/relay/layout'
import { parse } from '@steamfield/relay/source'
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

const crosses = (p, q) => {
  const [across, down] = p.a.y === p.b.y ? [p, q] : [q, p]
  if (across.a.y !== across.b.y || down.a.x !== down.b.x) return false
  const between = (v, a, b) => v > Math.min(a, b) && v < Math.max(a, b)
  return between(down.a.x, across.a.x, across.b.x) && between(across.a.y, down.a.y, down.b.y)
}
/** Links between the same two parts run beside each other all the way. */
function pairsNeverCross(drawn, g) {
  const pair = ({ from, to }) => [from, to].sort().join()
  for (const [i, route] of g.routes.entries())
    for (const [j, other] of g.routes.entries())
      if (i < j && pair(drawn.edges[i]) === pair(drawn.edges[j]))
        for (const p of lengths(route))
          for (const q of lengths(other)) assert.ok(!crosses(p, q), route.key + ' crosses ' + other.key)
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
  'three links with text into a group': view(
    'a[Shop]\nsubgraph g[Core]\nb[Bank]\nend\na --> b',
    [['a', 'b', 'charge'], ['a', 'b', 'refund'], ['a', 'b', 'check']],
    'TB',
  ),
  'two links with text each way into a group': view(
    'a[Shop]\nsubgraph g[Core]\nb[Bank] --> c[Ledger]\nend\na --> b',
    [['a', 'b', 'charge'], ['b', 'a', 'refund'], ['a', 'b', 'check'], ['b', 'a', 'void'], ['b', 'c']],
  ),
  'two links each way inside a group': view('subgraph g[Core]\na[Shop] --> b[Bank]\nend', [
    ['a', 'b'],
    ['b', 'a'],
    ['a', 'b'],
    ['b', 'a'],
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

// Three labels between two parts take more room than a phone has. The reader scrolls the next size up.
const scrolls = ['three links with text into a group', 'two links with text each way into a group']
for (const [name, drawn] of Object.entries(drawings))
  for (const width of [1088, 720, scrolls.includes(name) ? 480 : 328])
    test(name + ' draws clear at ' + width, async () => {
      const g = value(await layout(drawn, width))
      assert.equal(g.width, width)
      clear(drawn, g)
      labelsClear(drawn, g)
      loopsBesideTheirPart(drawn, g)
      pairsNeverCross(drawn, g)
    })

test('with room, parts joined by several links with text stay side by side', async () => {
  const grouped = view('subgraph money[Money]\na[Shop] --> b[Bank]\nend', [['a', 'b', 'charge'], ['a', 'b', 'refund'], ['a', 'a', 'retry']])
  for (const drawn of [drawings['three links with text'], grouped]) {
    const { boxes: [a, b] } = value(await layout(drawn, 1088))
    assert.ok(a.x + a.w < b.x && a.y < b.y + b.h && b.y < a.y + a.h, 'the parts are stacked')
  }
})

test('a loop is tall enough to see, and its part grows to hold several', async () => {
  const g = value(await layout(drawings['two loops on one part'], 1088))
  for (const { key, points } of g.routes.slice(1)) assert.ok(Math.abs(points[0].y - points.at(-1).y) >= 24, key)
})

for (const direction of ['RL', 'TB', 'BT'])
  test('repeated links and a loop keep the direction ' + direction, async () => {
    const drawn = view('a[Shop] --> b[Bank]', [['a', 'b'], ['a', 'b'], ['b', 'b']], direction)
    for (const width of [1088, 328]) {
      const g = value(await layout(drawn, width))
      clear(drawn, g)
      loopsBesideTheirPart(drawn, g)
      const [a, b] = ['a', 'b'].map((id) => g.boxes.find((box) => box.id === id))
      const [first, second] = direction === 'TB' ? [a, b] : [b, a]
      assert.ok(direction === 'RL' ? first.x + first.w < second.x : first.y + first.h < second.y, 'at ' + width)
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
  for (const { boxes, routes } of Object.values(scene.layouts)) {
    const box = boxes.find(({ id }) => id === 'b')
    const [message] = routes[1].messages
    assert.ok(message.width > 0, 'the message is below the drawing')
    assert.ok(Math.abs(message.y - box.y - box.h / 2) <= box.h / 2 + 24, 'the message is away from its part')
    assert.deepEqual(
      routes.map(({ key, messages = [] }) => [key, messages.map(({ step }) => step)]),
      [['a>b', []], ['b>b', ['again']]],
    )
  }
})
