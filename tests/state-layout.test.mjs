/** State diagrams as a reader sees them, before the renderer adds ink. */
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { layout } from 'relay-diagrams/layout'
import { value } from './fixtures.mjs'
import { clear } from './geometry.mjs'

const part = (id, label = id, subtitle = '') => ({
  id, label, subtitle, shape: 'round', kind: 'service', group: null, inside: null,
  outside: false, status: false, owners: [], details: [], rows: [],
})
const mark = (id, kind) => ({
  ...part(id, { start: 'Start', end: 'End', choice: 'Choice', fork: 'Split', join: 'Join' }[kind]),
  mark: kind, shape: { start: 'circle', end: 'circle', choice: 'diamond' }[kind] ?? 'square',
})
const group = (id, nodes, parent) => ({ id, label: id, nodes, inside: null, ...(parent && { parent }) })
const link = (from, to, label = '', suffix = '') => ({
  id: from + '>' + to + suffix, from, to, label, style: 'solid', weight: 'normal', heavy: false,
})
const machine = (parts, edges = [], groups = []) => ({
  type: 'state', path: 'diagram', title: '', summary: '', direction: 'LR', story: null, edges, groups,
  nodes: parts.map((p) => ({ ...p, group: groups.find((g) => g.nodes.includes(p.id))?.id ?? null })),
})
const chain = (n) => {
  const parts = Array.from({ length: n }, (_, i) => part('S' + i))
  return machine(parts, parts.slice(1).map((p, i) => link(parts[i].id, p.id)))
}

const start = 'start of diagram'
const end = 'end of diagram'
const order = machine([
  mark(start, 'start'), part('Placed'), part('Paid'), mark('stock', 'choice'), part('Refunded'),
  mark('start of Shipping', 'start'), part('Packing'), part('away', 'On its way'), part('Delivered'),
  mark(end, 'end'),
], [
  link(start, 'Placed'), link('Placed', 'Paid', 'card approved'), link('Paid', 'stock'),
  link('stock', 'Shipping', 'in stock'), link('stock', 'Refunded', 'sold out'),
  link('start of Shipping', 'Packing'), link('Packing', 'away'), link('Shipping', 'Delivered', 'arrives'),
  link('Delivered', end), link('Refunded', end),
], [group('Shipping', ['start of Shipping', 'Packing', 'away'])])

const right = (b) => b.x + b.w
const bottom = (b) => b.y + b.h
const center = (b) => b.x + b.w / 2
const middle = (b) => b.y + b.h / 2
const box = (g, id) => g.boxes.find((b) => b.id === id)
const route = (g, key) => g.routes.find((r) => r.key === key)

// Room for these words at 12 px in Relay's system font envelope, including its one pixel guard.
const widths = {
  'card approved': 99, card: 31, approved: 65, 'in stock': 55, 'sold out': 56, arrives: 49,
  retry: 35, go: 18, next: 32, stop: 31, wait: 31, back: 33, again: 39, payment: 61, failed: 40,
  'please retry now': 115, 'please retry': 83, 'retry now': 67, please: 46, now: 29,
  Placed: 46, Paid: 31, Packing: 55, 'On its way': 73, Refunded: 67, Delivered: 66,
  A: 11, B: 11, C: 10, D: 11, Job10: 42, S29: 27,
}
function textAreas(view, g, phone) {
  return g.routes.flatMap(({ key, label, points }, i) => {
    if (!label) return []
    const text = view.edges[i].label
    const lines = label.lines ?? [text]
    assert.equal(lines.join(' '), text.replaceAll('\n', ' '), key + ' lost words')
    for (const line of lines) assert.ok(widths[line], 'missing 12 px measurement for ' + line)
    const w = Math.max(...lines.map((line) => widths[line]))
    const area = { id: key, x: label.x - w / 2, y: label.y - 12, w, h: 16 + 15 * (lines.length - 1) }
    assert.ok(area.x >= 0 && right(area) <= g.width && area.y >= 0 && bottom(area) <= g.height,
      key + ' has no room for its text at 12 px')
    const onLink = phone && points.every((p) => p.x === label.x)
    return [{ ...area, onLink }]
  })
}

function checked(view, result, width) {
  const g = value(result)
  clear(view, g, textAreas(view, g, width === 328))
  for (const b of g.boxes) {
    const node = view.nodes.find((n) => n.id === b.id)
    assert.equal(b.lines.join(' '), node.mark ? '' : node.label, b.id + ' name')
    assert.ok([b.x, b.y, b.w, b.h].every(Number.isInteger), b.id + ' is between pixels')
    if (!node.mark && width === 328) {
      const room = widths[node.label] ?? (node.id.startsWith('Job') ? widths.Job10 : widths.S29)
      assert.ok(b.w >= 16 + room && b.titleY >= 12 && b.titleY + 4 <= b.h, b.id + ' name needs 12 px')
    }
  }
  return g
}
const draw = async (view, width = 1088) => checked(view, await layout(view, width), width)

test('a lone short state keeps no room for Now in a still', async () => {
  const [paid] = (await draw(machine([part('Paid')]))).boxes
  assert.deepEqual([paid.w, paid.h], [84, 52])
})

test('each subtitle line adds 18 px, even for an 80 character subtitle', async () => {
  const subtitle = 'Waiting for a shipping address and a phone number before we can send the package'
  const [paid] = (await draw(machine([part('Paid', 'Paid', subtitle)]))).boxes
  assert.equal(paid.subtitle.join(' '), subtitle)
  assert.ok(paid.subtitle.length > 1, 'long subtitle did not wrap')
  assert.equal(paid.h, 52 + 18 * paid.subtitle.length)
})

test('a phone breaks an 80 letter name without shrinking it or losing letters', async () => {
  const name = 'W'.repeat(80)
  const g = value(await layout(machine([part('long', name)]), 328))
  const [b] = g.boxes
  assert.equal(b.lines.join(''), name)
  assert.ok(b.w >= 124 && b.w <= 150)
  for (const line of b.lines) assert.ok(line.length * 13 <= b.w - 16, 'line too long at 12 px')
  assert.ok(b.h >= b.lines.length * 12, 'not enough height for the name')
})

test('a start alone before a state leaves a 27 px gap', async () => {
  const g = await draw(machine([mark(start, 'start'), part('Paid')], [link(start, 'Paid')]))
  assert.equal(box(g, 'Paid').x - right(box(g, start)), 27)
})

for (const [direction, label, gap] of [['LR', '', 52], ['RL', 'retry', 79], ['TB', '', 52], ['BT', '', 52]])
  test(`${direction} leaves ${gap} px between states${label && ' for ' + label}`, async () => {
    const view = machine([part('A'), part('B')], [link('A', 'B', label)])
    const g = await draw({ ...view, direction })
    const a = box(g, 'A'), b = box(g, 'B')
    const gaps = { LR: b.x - right(a), RL: a.x - right(b), TB: b.y - bottom(a), BT: a.y - bottom(b) }
    assert.equal(gaps[direction], gap)
  })

for (const width of [1088, 328]) {
  test('the order keeps both dots, the ring and the diamond at their own sizes at ' + width, async () => {
    const g = await draw(order, width)
    for (const [id, size] of [[start, 14], ['start of Shipping', 14], [end, 18], ['stock', 30]]) {
      const b = box(g, id)
      assert.deepEqual([b.w, b.h], [size, size], id)
    }
    const choice = box(g, 'stock')
    for (const p of [g.routes[2].points.at(-1), g.routes[3].points[0], g.routes[4].points[0]])
      assert.ok(p.x === center(choice) || p.y === middle(choice), 'link misses a tip of the choice')
  })
}

for (const [name, view] of [
  ['left to right', order],
  ['with no direction', { ...order, direction: 'TB', anyDirection: true }],
]) {
  test('the order ' + name + ' reads across two rows at 1088 px', async () => {
    const g = await draw(view)
    assert.ok(g.width <= 1088, 'the order scrolls sideways')
    const placed = box(g, 'Placed'), paid = box(g, 'Paid'), delivered = box(g, 'Delivered')
    assert.ok(right(placed) < paid.x && Math.abs(middle(placed) - middle(paid)) < paid.h, 'payment runs down')
    assert.ok(delivered.y > bottom(placed), 'delivery never folds onto a second row')
    assert.ok(right(box(g, 'Packing')) < box(g, 'away').x, 'Shipping runs down')
  })

  test('the order ' + name + ' turns down when the rows no longer fit', async () => {
    const g = await draw(view, 520)
    assert.ok(g.width <= 520)
    assert.ok(bottom(box(g, 'Placed')) < box(g, 'Paid').y, 'payment still runs across')
  })
}

test('wide composite states leave 24 px between levels and 40 above their contents', async () => {
  const g = await draw(machine([part('Paid')], [], [group('A', []), group('B', ['Paid'], 'A')]))
  const [outer, inner] = g.groups
  assert.deepEqual([inner.x - outer.x, inner.y - outer.y, right(outer) - right(inner),
    bottom(outer) - bottom(inner)], [24, 40, 24, 24])
})

test('on a phone Refunded sits beside the choice and the other states follow one column', async () => {
  const g = await draw(order, 328)
  assert.ok(g.width <= 328, 'the order scrolls sideways')
  const stock = box(g, 'stock'), refund = box(g, 'Refunded')
  assert.ok(refund.x > right(stock) && refund.y < middle(stock) && bottom(refund) > middle(stock))
  assert.ok(refund.w <= 128)
  for (const b of g.boxes.filter((b) => b !== refund)) {
    assert.equal(center(b), center(stock), b.id + ' left the column')
    if (b.lines.length) assert.ok(b.w >= 124 && b.w <= 150, b.id + ' width')
  }
  const shipping = g.groups[0]
  assert.ok(shipping.y > bottom(stock) && bottom(shipping) < box(g, 'Delivered').y)
})

for (const [label, gap] of [['next', 58], ['payment\nfailed', 73]]) {
  test('a phone leaves ' + gap + ' px for text on the link to the next state', async () => {
    const view = machine([part('A'), part('B')], [link('A', 'B', label)])
    const g = await draw(view, 328)
    const a = box(g, 'A'), b = box(g, 'B')
    const [{ points, label: at }] = g.routes
    assert.equal(a.x, 8)
    assert.equal(b.y - bottom(a), gap)
    assert.ok(points.every((p) => p.x === center(a)), 'link leaves the middle of the column')
    assert.equal(at.x, center(a))
    assert.ok(at.y > bottom(a) && at.y < b.y)
  })
}

test('ten states put each return label by its source and the shorter lane nearest on a phone', async () => {
  const view = chain(10)
  view.edges.push(link('S7', 'S3', 'retry'), link('S9', 'S1', 'back'))
  const g = await draw(view, 328)
  assert.ok(g.width <= 328, 'ten states need horizontal scrolling')
  const lanes = g.routes.slice(-2).map(({ key, label, points }, i) => {
    const source = box(g, i ? 'S9' : 'S7')
    assert.equal(points[0].x, right(source), key + ' leaves on the wrong side')
    const left = label.x - (i ? 33 : 35) / 2
    assert.ok(Math.abs(left - right(source) - 10) <= 0.5, key + ' text should start 10 px from its state')
    assert.ok(label.y >= source.y && label.y < points[0].y, key + ' text belongs above its own departure')
    const lane = Math.max(...points.map((p) => p.x))
    assert.ok(lane > right(source) + 10 + 35, key + ' runs through the text column')
    return lane
  })
  assert.equal(lanes[1] - lanes[0], 8, 'the longer return belongs one lane farther out')
})

test('a three-way choice keeps all three destinations in the phone column', async () => {
  const view = machine([mark('pick', 'choice'), part('A'), part('B'), part('C')], [
    link('pick', 'A', 'go'), link('pick', 'B', 'wait'), link('pick', 'C', 'stop'),
  ])
  const g = await draw(view, 328)
  assert.ok(g.width <= 328, 'three ways out need scrolling')
  const pick = box(g, 'pick')
  for (const b of g.boxes.filter((b) => b !== pick)) {
    assert.equal(center(b), center(pick), b.id + ' moved beside the choice')
    assert.ok(b.y > bottom(pick), b.id + ' precedes the choice')
  }
})

for (const [returns, limit] of [[3, 96], [17, 72]]) {
  test(`a busy state grows to hold ${returns} return labels wrapped at ${limit} px`, async () => {
    const view = chain(returns + 1)
    for (let i = 0; i < returns; i++) view.edges.push(link('S' + returns, 'S' + i, 'please retry now'))
    const g = await draw(view, 328)
    const source = box(g, 'S' + returns)
    assert.ok(source.h > 52, 'the state never grew for its links')
    for (const { key, label, points } of g.routes.slice(returns)) {
      assert.ok(label.lines?.every((line) => widths[line] <= limit), key + ' text is too wide')
      assert.ok(label.y >= source.y && label.y + 15 < points[0].y, key + ' text left its state')
    }
    if (returns === 17) assert.ok(g.width > 328, 'the lanes must scroll instead of shrinking the text')
  })
}

test('a phone group encloses its return lane and text and the exit crosses at 90 degrees', async () => {
  const view = machine([part('A'), part('B'), part('C'), part('D')], [
    link('A', 'B'), link('B', 'C'), link('C', 'A', 'retry'), link('C', 'D'),
  ], [group('Job', ['A', 'B', 'C'])])
  const g = await draw(view, 328)
  const [job] = g.groups
  const { points, label } = route(g, 'C>A')
  for (const p of points)
    assert.ok(p.x > job.x && p.x < right(job) && p.y > job.y && p.y < bottom(job), 'return left Job')
  assert.ok(label.x + 35 / 2 < right(job) && label.y + 4 < bottom(job), 'retry text left Job')
  const exit = route(g, 'C>D').points
  assert.ok(exit.some((p, i) => i && exit[i - 1].y <= bottom(job) && p.y > bottom(job) &&
    p.x === exit[i - 1].x && p.x > job.x && p.x < right(job)), 'exit must cross the bottom at 90 degrees')
})

function parallel(n) {
  const jobs = Array.from({ length: n }, (_, i) => part('Job' + i))
  return machine([part('A'), mark('split', 'fork'), ...jobs, mark('join', 'join'), part('B')], [
    link('A', 'split'), ...jobs.map((p) => link('split', p.id)),
    ...jobs.map((p) => link(p.id, 'join')), link('join', 'B'),
  ])
}

for (const [width, jobs] of [[1088, 2], [328, 2], [1088, 11], [328, 11]]) {
  test(`a fork and join with ${jobs + 1} links each stop just past their links at ${width} px`, async () => {
    const view = parallel(jobs)
    const g = await draw(view, width)
    const across = width === 1088
    const axis = across ? 'y' : 'x'
    for (const id of ['split', 'join']) {
      const bar = box(g, id)
      assert.equal(across ? bar.w : bar.h, 6, id + ' must stand across the flow')
      const branches = view.edges.flatMap(({ from, to }, i) => {
        const { points } = g.routes[i]
        if (id === 'split' && from === id) return [points[0][axis]]
        if (id === 'join' && to === id) return [points.at(-1)[axis]]
        return []
      }).sort((a, b) => a - b)
      if (across) {
        for (const [i, p] of branches.slice(1).entries())
          assert.equal(p - branches[i], 22, id + ' branch spacing')
      }
      const single = id === 'split' ? g.routes[0].points.at(-1) : g.routes.at(-1).points[0]
      const before = Math.min(single[axis], ...branches) - bar[axis]
      const after = (across ? bottom(bar) : right(bar)) - Math.max(single[axis], ...branches)
      for (const extra of [before, after])
        assert.ok(extra >= 18 && extra <= 22, id + ' extends ' + extra + ' px past its outer link')
    }
  })
}

const repeated = machine([part('A'), part('B')], [
  link('A', 'B', 'go'), link('A', 'B', 'next', '#2'), link('B', 'A', 'retry'), link('B', 'A', 'back', '#2'),
])
for (const [name, view] of [
  ['a state that returns to itself', machine([part('A')], [link('A', 'A', 'again')])],
  ['two links each way', repeated],
  ['a chain of thirty states', chain(30)],
]) {
  test(name + ' keeps every link traceable at both widths', async () => {
    for (const width of [1088, 328]) await draw(view, width)
  })
}

const tooMany = chain(30)
tooMany.edges.push(...tooMany.edges.map(({ from, to }) => link(to, from)), link('S0', 'S2'),
  link('S0', 'S3'), link('S0', 'S4'))
for (const [what, view, reason] of [
  ['a sequence', { ...chain(1), sequence: { items: [] } }, /sequence/i],
  ['31 states', chain(31), /graph|state|part/i],
  ['61 links', tooMany, /graph|link|edge/i],
]) {
  test('state layout refuses ' + what, async () => {
    const result = await layout(view, 1088)
    assert.equal(result.ok, false)
    assert.equal(result.diagnostics[0].code, 'E_LAYOUT')
    assert.match(result.diagnostics[0].message, reason)
  })
}

function randomMachine(seed, largest) {
  let state = Math.imul(seed, 0x9e3779b1)
  function pick(n) {
    state = (Math.imul(1664525, state) + 1013904223) >>> 0
    return Math.floor(state * n / 2 ** 32)
  }
  const count = largest ? 30 : 5 + pick(25)
  const total = largest ? 60 : count + pick(count + 1)
  const nodes = Array.from({ length: count }, (_, i) => part('S' + i))
  const edges = new Map()
  while (edges.size < total) {
    const a = pick(count), b = (a + 1 + pick(count - 1)) % count
    const edge = link(nodes[a].id, nodes[b].id, ['go', 'wait', 'retry'][pick(3)])
    edges.set(edge.id, edge)
  }
  return machine(nodes, [...edges.values()])
}

for (let seed = 1; seed <= 50; seed++) {
  const largest = seed === 50
  const view = randomMachine(seed, largest)
  test(`${view.nodes.length} states and ${view.edges.length} links stay clear at both widths, seed ${seed}`,
    async () => {
      const start = process.cpuUsage()
      const wide = await layout(view, 1088)
      const phone = await layout(view, 328)
      const { user, system } = process.cpuUsage(start)
      checked(view, wide, 1088)
      checked(view, phone, 328)
      if (largest)
        assert.ok(user + system <= 3_000_000, 'both layouts took ' + (user + system) / 1000 + ' ms CPU')
    })
}
