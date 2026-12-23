/** Tables and the words at both ends of a relationship, before rendering. */
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { layout } from 'relay-diagrams/layout'
import { view as shop } from './er-fixtures.mjs'
import { value } from './fixtures.mjs'
import { clear } from './geometry.mjs'

const table = (id, rows = []) => ({
  id, label: id, subtitle: '', shape: 'square', kind: 'service', group: null, inside: null,
  outside: false, status: false, owners: [], details: [], rows: [],
  ...(rows.length && { sections: [{ kind: 'fields', rows }] }),
})
const words = { one: 'one', maybe: 'one or none', any: 'any number', some: 'at least one' }
const link = (from, to, label = 'has', a = 'one', b = 'any') => ({
  id: from + '>' + to, from, to, label, style: 'solid', weight: 'normal', heavy: false,
  ends: { from: a, to: b }, endWords: { from: words[a], to: words[b] },
})
const store = (nodes, edges = [], groups = []) => ({ ...shop, anyDirection: true, nodes, edges, groups })
const tables = (length) => Array.from({ length }, (_, i) => table('T' + i))
const pair = (edge) => store([table('A'), table('B')], [edge])
const right = (b) => b.x + b.w
const bottom = (b) => b.y + b.h
const box = (g, id) => g.boxes.find((b) => b.id === id)

// System font envelope at 12 px, regular at the ends and semibold in the middle.
const widths = {
  one: 24, 'one or none': 74, 'one or': 40, or: 14, 'or none': 48, none: 31,
  'any number': 74, any: 24, number: 48, 'at least one': 73, at: 14, least: 31, 'at least': 46,
  has: 25, places: 45, 'goes to': 52, goes: 34, to: 16, 'is for': 36, is: 13, for: 21,
  'is paid by': 67, 'is paid': 46, paid: 31, 'paid by': 51, by: 18, contains: 59, 'is paid for by': 90,
}
function area(id, at, text, arrow = false) {
  const lines = at.lines ?? [text]
  assert.equal(lines.join(' '), text, id + ' lost words')
  for (const line of lines) assert.ok(widths[line], 'missing width for ' + line)
  const w = Math.max(...lines.map((line, i) => widths[line] + (arrow && i === lines.length - 1 ? 14 : 0)))
  const offset = at.anchor === 'start' ? 0 : at.anchor === 'end' ? w : w / 2
  return { id, x: at.x - offset, y: at.y - 12, w, h: 16 + 15 * (lines.length - 1) }
}

function checked(view, result, width) {
  const g = value(result)
  const areas = []
  for (const [i, { key, points, ends, label, reads }] of g.routes.entries()) {
    const edge = view.edges[i]
    assert.deepEqual(Object.keys(ends ?? {}).sort(), Object.keys(edge.endWords).sort(), key)
    const lane = width === 328 && !g.groups.length && points.some((p) => p.x >= 294)
    const texts = []
    for (const [side, p, q] of [
      ['from', points[0], points[1]], ['to', points.at(-1), points.at(-2)],
    ]) {
      if (!edge.endWords[side]) continue
      const at = ends[side]
      assert.ok(['start', 'end'].includes(at.anchor), key + ' ' + side)
      const t = area(key + ' ' + side, at, edge.endWords[side])
      if (lane) {
        const b = box(g, edge[side])
        assert.ok(bottom(t) > b.y && t.y < bottom(b), t.id + ' left its table')
      }
      texts.push(t)
      const reach = { one: 20, some: 20, any: 23, maybe: 23 }[edge.ends[side]]
      const dx = Math.sign(q.x - p.x), dy = Math.sign(q.y - p.y)
      assert.ok(Math.abs(q.x - p.x) + Math.abs(q.y - p.y) >= reach, key + ' bends inside its mark')
      if (width === 1088 && dx) {
        assert.equal(at.x, p.x + dx * 6, key + ' end inset')
        assert.equal(at.anchor, dx > 0 ? 'start' : 'end')
        assert.ok([-12, 21].includes(at.y - p.y), key + ' end baseline')
      }
      // A mark can touch its own line. Its footprint must still stay clear of the words.
      areas.push({ id: key, onLink: true, x: p.x + Math.min(0, dx * reach) - (dy ? 7 : 0),
        y: p.y + Math.min(0, dy * reach) - (dx ? 7 : 0), w: dx ? reach : 14, h: dy ? reach : 14 })
    }
    if (label) texts.push({ ...area(key, label, edge.label, !!reads), onLink: !lane })
    for (const t of texts) {
      assert.ok(t.x >= 0 && t.y >= 0 && right(t) <= g.width && bottom(t) <= g.height, t.id + ' clipped')
      if (lane) assert.ok(t.x > 234 && right(t) < 294 && t.w <= 56, t.id + ' outside phone text column')
    }
    areas.push(...texts)
  }
  clear(view, g, areas)
  return g
}
const draw = async (view, width = 1088) => checked(view, await layout(view, width), width)

test('a table without fields draws only its name', async () => {
  const [b] = (await draw(store([table('Order')]))).boxes
  assert.deepEqual([b.lines, b.w, b.sections, b.rows], [['Order'], 230, undefined, []])
})

const fields = (length) => Array.from({ length }, (_, i) => ({ name: 'field' + i, type: 'int' }))
for (const [count, more] of [[10, undefined], [11, 1], [40, 30]]) {
  test(count + ' fields show the first ten and count only the hidden ones', async () => {
    const [b] = (await draw(store([table('A', fields(count))]))).boxes
    assert.deepEqual([b.titleY, b.h, b.rows], [27, more ? 286 : 264, []])
    const rows = [53, 75, 97, 119, 141, 163, 185, 207, 229, 251].map((y, i) =>
      ({ y, lines: ['field' + i], type: ['int'] }))
    assert.deepEqual(b.sections, [{ rows, ...(more && { more: { y: 273, count: more } }) }])
  })
}

test('a subtitle moves the first field down another 18 px', async () => {
  const [b] = (await draw(store([{ ...table('A', fields(1)), subtitle: 'Archived' }]))).boxes
  assert.deepEqual([b.sections[0].rows[0].y, b.h], [71, 84])
})

test('the widest set of keys reserves room even on a field without keys', async () => {
  const rows = [{ name: 'id', type: 'int', keys: ['primary', 'foreign'] },
    { name: 'W'.repeat(9), type: 'string' }, { name: 'last', type: 'int' }]
  const view = store([table('A', rows)])
  const [wide] = (await draw(view)).boxes
  // Even at 13 px the name and type need 115 and 38 px, between insets of 53 and 14.
  assert.ok(wide.w >= 53 + 115 + 12 + 38 + 14 && wide.w <= 300)
  assert.equal(wide.sections[0].rows[1].typeY, undefined)
  const [phone] = (await draw(view, 328)).boxes
  assert.equal(phone.w, 230)
  assert.deepEqual(phone.sections[0].rows[1], { y: 75, lines: ['W'.repeat(9)], type: ['string'], typeY: 97 })
  assert.deepEqual([phone.sections[0].rows[2].y, phone.h], [119, 132])
  const [plain] = (await draw(store([table('A', rows.slice(1))]), 328)).boxes
  assert.deepEqual(plain.sections[0].rows[0], { y: 53, lines: ['W'.repeat(9)], type: ['string'] })
})

for (const field of ['name', 'type']) {
  test('an 80-letter field ' + field + ' wraps before the next field', async () => {
    const long = 'W'.repeat(80)
    const view = store([table('A', [{ name: 'id', type: 'int', [field]: long }, ...fields(1)])])
    for (const width of [1088, 328]) {
      const [b] = (await draw(view, width)).boxes
      assert.equal(b.w, width === 328 ? 230 : 300)
      const [first, next] = b.sections[0].rows
      const lines = field === 'name' ? first.lines : first.type
      assert.equal(lines.join(''), long)
      for (const line of lines) assert.ok(line.length * 13 <= b.w - 28)
      assert.ok(next.y >= (field === 'type' ? first.typeY : first.y) + lines.length * 22)
      assert.equal(b.h, next.y + 13)
    }
  })
}

test('the shop fits three columns on a wide page', async () => {
  const view = { ...shop, anyDirection: true }
  const g = await draw(view)
  assert.ok(g.width <= 1088 && g.height <= 620)
  assert.equal(new Set(g.boxes.map((b) => b.x)).size, 3)
  for (const b of g.boxes) assert.equal(b.w, 230)
  assert.deepEqual((await draw(view)).boxes, g.boxes, 'column choices changed on a second layout')
})

test('a bent link reads along the longest stretch carrying its label', async () => {
  const g = await draw({ ...shop, anyDirection: true })
  const bent = g.routes.filter(({ points }) => points.length > 2)
  assert.ok(bent.length)
  for (const { points, reads, label, key } of bent) {
    const runs = points.slice(1).map((b, i) => {
      const a = points[i]
      const length = Math.abs(b.y - a.y) + Math.abs(b.x - a.x)
      const arrow = b.x < a.x ? 'left' : b.y < a.y ? 'up' : undefined
      const middle = (a.y + b.y) / 2
      const centered = a.y === b.y ? Math.abs(label.x - (a.x + b.x) / 2) <= 0.5
        : label.y - 12 <= middle && middle <= label.y + 4
      return { length, arrow, centered }
    })
    const longest = Math.max(...runs.map((r) => r.length))
    assert.ok(runs.some((r) => r.length === longest && r.arrow === reads && r.centered), key)
  }
})

test('the shop stacks in source order with room for the four direct links on a phone', async () => {
  const g = await draw({ ...shop, anyDirection: true }, 328)
  assert.equal(g.width, 328)
  const boxes = shop.nodes.map(({ id }) => box(g, id))
  for (const b of boxes) assert.deepEqual([b.x, b.w], [4, 230])
  assert.deepEqual(boxes.slice(1).map((b, i) => b.y - bottom(boxes[i])), [88, 88, 88, 88, 40])
  for (const i of [1, 2, 4, 5]) {
    const { points, reads } = g.routes[i]
    assert.ok(points.every((p) => p.x === 90))
    assert.equal(reads, i === 2 ? 'up' : undefined)
  }
  for (const i of [0, 3]) assert.equal(Math.max(...g.routes[i].points.map((p) => p.x)), 294)
})

test('four overlapping phone lanes leave 56 px for words including a return arrow', async () => {
  const view = store(tables(8), [
    link('T4', 'T0', 'goes to'), link('T1', 'T5'), link('T2', 'T6'), link('T3', 'T7'),
  ])
  const g = await draw(view, 328)
  assert.equal(g.width, 328)
  const lanes = g.routes.map(({ points }) => Math.max(...points.map((p) => p.x)))
  assert.deepEqual(lanes.sort((a, b) => a - b), [294, 302, 310, 318])
  assert.equal(g.routes[0].reads, 'up')
  assert.deepEqual(g.routes[0].label.lines, ['goes', 'to'])
})

test('a leftward relationship needs no arrow when it runs down on a phone', async () => {
  const { anyDirection, ...view } = pair(link('A', 'B'))
  view.direction = 'RL'
  assert.equal((await draw(view)).routes[0].reads, 'left')
  const [{ points, reads }] = (await draw(view, 328)).routes
  assert.ok(points[0].y < points.at(-1).y)
  assert.equal(reads, undefined)
})

for (const [direction, reads] of [['LR'], ['RL', 'left'], ['TB'], ['BT', 'up']]) {
  test(direction + ' places the arrow and the words according to the way the link runs', async () => {
    const view = pair(link('A', 'B'))
    delete view.anyDirection
    const g = await draw({ ...view, direction })
    const [{ points, ends, reads: arrow }] = g.routes
    assert.equal(arrow, reads)
    const start = points[0], end = points.at(-1)
    const [a, b] = reads ? [end, start] : [start, end]
    const [near, far] = reads ? [ends.to, ends.from] : [ends.from, ends.to]
    if (direction === 'TB' || direction === 'BT') {
      assert.ok(a.y < b.y && a.x === b.x)
      assert.deepEqual([near.x - a.x, near.y - a.y, near.anchor], [14, 17, 'start'])
      assert.deepEqual([far.x - b.x, far.y - b.y, far.anchor], [14, -8, 'start'])
    } else {
      assert.ok(a.x < b.x && a.y === b.y)
      assert.deepEqual([near.y - a.y, far.y - b.y], [-12, -12])
    }
  })
}

for (const [label, width] of [['is', 13], ['is paid for by', 90]]) {
  test('two tables run across and center "' + label + '" clear of both ends', async () => {
    const g = await draw(pair(link('A', 'B', label, 'maybe', 'any')))
    const [{ points, ends, label: at, reads }] = g.routes
    const a = points[0], b = points.at(-1)
    assert.equal(reads, undefined)
    assert.ok(b.x - a.x >= 74 + 74 + 40, 'gap must include both marks')
    assert.equal(a.y, b.y)
    assert.ok(Math.abs(at.x - (a.x + b.x) / 2) <= 0.5)
    const room = ends.to.x - ends.from.x - 148
    assert.ok(room >= width ? at.y < a.y : at.y > a.y, 'middle text on wrong side')
  })
}

test('a page too narrow for three columns turns a chain down', async () => {
  const g = await draw(store(tables(3), [link('T0', 'T1'), link('T1', 'T2')]), 800)
  assert.ok(g.width <= 800)
  assert.ok(bottom(box(g, 'T0')) < box(g, 'T1').y && bottom(box(g, 'T1')) < box(g, 'T2').y)
})

test('a plain end and an empty label leave only the words at the other end', async () => {
  const edge = { ...link('A', 'B', '', 'none'), endWords: { to: 'any number' } }
  const [{ label, reads }] = (await draw(pair(edge))).routes
  assert.deepEqual([label, reads], [null, undefined])
})

test('a relationship stops at the subgraph with its words outside', async () => {
  const sales = { id: 'Sales', label: 'Sales', nodes: ['A'], inside: null }
  const view = store([{ ...table('A'), group: 'Sales' }, table('B')], [link('B', 'Sales')], [sales])
  for (const width of [1088, 328]) {
    const g = await draw(view, width)
    const [s] = g.groups
    const t = area('Sales', g.routes[0].ends.to, 'any number')
    assert.ok(right(t) < s.x || t.x > right(s) || bottom(t) < s.y || t.y > bottom(s))
  }
})

test('a self relationship leaves and returns on the right', async () => {
  const view = store([table('A')], [link('A', 'A')])
  for (const width of [1088, 328]) {
    const g = await draw(view, width)
    const [{ points }] = g.routes
    const x = right(g.boxes[0])
    assert.deepEqual([points[0].x, points.at(-1).x], [x, x])
    assert.ok(points.slice(1, -1).every((p) => p.x > x))
  }
})

test('four mutually related tables keep even the link within a column clear', async () => {
  const nodes = tables(4)
  const edges = nodes.flatMap((a, i) => nodes.slice(i + 1).map((b) => link(a.id, b.id, 'has', 'one', 'one')))
  const view = store(nodes, edges)
  const g = await draw(view)
  assert.ok(g.width <= 1088)
  const i = edges.findIndex(({ from, to }) => box(g, from).x === box(g, to).x)
  assert.ok(i >= 0)
  const x = right(box(g, edges[i].from))
  assert.ok(g.routes[i].points.some((p) => p.x > x), 'the link needs the gap on the right')
  await draw(view, 328)
})

const parallel = (count) => Array.from({ length: count }, (_, i) =>
  ({ ...link('A', 'B'), id: i ? 'A>B#' + (i + 1) : 'A>B' }))
const fan = (count) => {
  const nodes = tables(count + 1)
  return store(nodes, nodes.slice(1).map((n) => link('T0', n.id)))
}
for (const [name, view] of [
  ['a hub with 15 neighbors', fan(15)],
  ['a hub with 29 neighbors', fan(29)],
  ['60 links between two tables', store([table('A'), table('B')], parallel(60))],
]) {
  test(name + ' keeps ports with words at least 38 px apart', async () => {
    for (const width of [1088, 328]) {
      const g = await draw(view, width)
      const hub = box(g, view.nodes[0].id)
      for (const x of [hub.x, right(hub)]) {
        const ports = g.routes.map((r) => r.points[0]).filter((p) => p.x === x).map((p) => p.y)
        ports.sort((a, b) => a - b)
        for (const [i, y] of ports.slice(1).entries()) assert.ok(y - ports[i] >= 38, 'crowded ports')
      }
    }
  })
}

for (const [what, view, reason] of [
  ['31 tables', store(tables(31)), /graph|table|part/i],
  ['61 links', store([table('A'), table('B')], parallel(61)), /graph|link|edges|limit/i],
  ['41 fields', store([table('A', fields(41))]), /part|table|section|field|row/i],
]) {
  test('ER layout refuses ' + what, async () => {
    const result = await layout(view, 1088)
    assert.equal(result.ok, false)
    assert.equal(result.diagnostics[0].code, 'E_LAYOUT')
    assert.match(result.diagnostics[0].message, reason)
  })
}

function randomStore(seed) {
  let state = Math.imul(seed, 0x9e3779b1)
  function pick(n) {
    state = (Math.imul(1664525, state) + 1013904223) >>> 0
    return Math.floor(state * n / 2 ** 32)
  }
  const count = seed === 40 ? 30 : 5 + pick(25)
  const total = seed === 40 ? 60 : count + pick(count + 1)
  const nodes = Array.from({ length: count }, (_, i) => table('T' + i, fields(pick(11))))
  const end = () => ['one', 'maybe', 'some', 'any'][pick(4)]
  const edges = new Map()
  while (edges.size < total) {
    const a = pick(count), b = (a + 1 + pick(count - 1)) % count
    const edge = link(nodes[a].id, nodes[b].id, ['has', 'is for'][pick(2)], end(), end())
    edges.set(edge.id, edge)
  }
  return store(nodes, [...edges.values()])
}

for (let seed = 1; seed <= 40; seed++) {
  const view = randomStore(seed)
  test(`${view.nodes.length} tables and ${view.edges.length} links stay clear at both widths, seed ${seed}`,
    async () => {
      const start = process.cpuUsage()
      const wide = await layout(view, 1088)
      const phone = await layout(view, 328)
      const { user, system } = process.cpuUsage(start)
      checked(view, wide, 1088)
      checked(view, phone, 328)
      if (seed === 40)
        assert.ok(user + system <= 1_000_000, 'both layouts took ' + (user + system) / 1000 + ' ms CPU')
    })
}
