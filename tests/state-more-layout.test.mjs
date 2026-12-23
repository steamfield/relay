/** State diagrams with simultaneous regions and notes, independent of the Mermaid reader. */
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { layout } from 'relay-diagrams/layout'
import { value } from './fixtures.mjs'
import { clear } from './geometry.mjs'
import { view as order } from './state-regions-fixtures.mjs'

const state = (id, label = id) => ({ ...order.nodes[0], id, label })
const note = (attached, number = 1, text = 'Keep the receipt') => ({
  ...state('note ' + number, text), shape: 'note', attached,
})
const link = (from, to, label = '') => ({ ...order.edges[0], id: from + '>' + to, from, to, label })
const group = (id, nodes, parent) => ({ id, label: id, nodes, inside: null, ...(parent && { parent }) })
const machine = (parts, edges = [], groups = [], direction = 'LR') => ({
  ...order, direction, edges, groups,
  nodes: parts.map((p) => ({ ...p, group: groups.find((g) => g.nodes.includes(p.id))?.id ?? null })),
})
const regions = (...members) => members.map((nodes, i) => ({
  ...group('Active region ' + (i + 1), nodes, 'Active'),
  label: 'Together, ' + (i + 1) + ' of ' + members.length,
  region: { index: i + 1, count: members.length },
}))
const box = (g, id) => g.boxes.find((b) => b.id === id)
const right = (b) => b.x + b.w
const bottom = (b) => b.y + b.h
const column = (a, b) => a.x < right(b) && b.x < right(a)

function checked(view, result) {
  const g = value(result)
  clear(view, g)
  for (const n of view.nodes.filter((p) => p.attached)) {
    const b = box(g, n.id)
    assert.equal(b.lines.join(' '), n.label.replaceAll('\n', ' '), n.id + ' lost words')
    assert.ok(b.h >= 12 * b.lines.length, n.id + ' has too little room for its lines')
  }
  return g
}
const draw = async (view, width) => checked(view, await layout(view, width))

function stacked(outer, rows, width) {
  const inset = width === 328 ? 8 : 12
  assert.ok(rows[0].y > outer.headingY + 5, 'first region covers the heading')
  for (const [i, row] of rows.entries()) {
    assert.equal(row.x - outer.x, inset, row.id + ' left inset')
    assert.equal(right(outer) - right(row), inset, row.id + ' right inset')
    if (i) assert.equal(row.y - bottom(rows[i - 1]), 12, row.id + ' gap')
  }
  assert.equal(bottom(outer) - bottom(rows.at(-1)), inset, 'bottom inset')
}

const jobs = [state('Pay'), state('Pack', 'Pack the order for dispatch'), state('Bill')]
const starts = jobs.map((_, i) => ({
  ...state('start of Active ' + (i + 1), 'Start'), shape: 'circle', mark: 'start',
}))
const ends = jobs.map((_, i) => ({
  ...state('end of Active ' + (i + 1), 'End'), shape: 'circle', mark: 'end',
}))
const together = machine([...jobs, ...starts, ...ends],
  jobs.flatMap(({ id }, i) => [link(starts[i].id, id), link(id, ends[i].id)]),
  [group('Active', []), ...regions(...jobs.map(({ id }, i) => [starts[i].id, id, ends[i].id]))])

for (const width of [1088, 328]) {
  for (const direction of ['LR', 'RL', 'TB', 'BT']) {
    test(`three regions with their own starts and ends stack at equal width in ${direction} at ${width}`,
      async () => {
        const g = await draw({ ...together, direction }, width)
        stacked(g.groups[0], g.groups.slice(1), width)
      })
  }

  test('one region with one state still has its own outline at ' + width, async () => {
    const view = machine([state('Pay')], [], [group('Active', []), ...regions(['Pay'])])
    const g = await draw(view, width)
    stacked(g.groups[0], g.groups.slice(1), width)
    const row = g.groups[1]
    assert.deepEqual([row.headingX - row.x, row.headingY - row.y], [12, 19])
  })

  test('four regions fit inside the third composite state at ' + width, async () => {
    const view = machine([...jobs, state('Ship')], [], [
      group('Shop', []), group('Order', [], 'Shop'), group('Active', [], 'Order'),
      ...regions(['Pay'], ['Pack'], ['Bill'], ['Ship']),
    ])
    const { groups } = await draw(view, width)
    for (const [i, inner] of groups.slice(1, 3).entries()) {
      const outer = groups[i]
      assert.ok(inner.x > outer.x && right(inner) < right(outer) &&
        inner.y > outer.headingY && bottom(inner) < bottom(outer), inner.id + ' left ' + outer.id)
    }
    stacked(groups[2], groups.slice(3), width)
  })

  test('shipping and invoicing read ' + (width === 328 ? 'down one column' : 'across') + ' at ' + width,
    async () => {
      const g = await draw(order, width)
      assert.ok(g.width <= width, 'the order scrolls sideways')
      stacked(g.groups[0], g.groups.slice(1), width)
      const where = width === 328 ? beside : above
      where(box(g, 'placed'), box(g, 'note 1'))
      where(box(g, 'delivered'), box(g, 'note 2'))
      for (const [from, to] of [['placed', 'check'], ['moving', 'door'], ['due', 'sent']]) {
        const a = box(g, from), b = box(g, to)
        if (width === 328) assert.ok(column(a, b) && bottom(a) < b.y, to + ' left the column')
        else assert.ok(right(a) < b.x, to + ' does not follow ' + from)
      }
    })

  const pair = [group('Active', []), ...regions(['Pay'], ['Pack'])]
  test('a link from outside reaches the state in the second region at ' + width, async () => {
    const view = machine([state('Start'), state('Pay'), state('Pack')], [link('Start', 'Pack')], pair)
    const g = await draw(view, width)
    const [outer, first, second] = g.groups
    const start = box(g, 'Start')
    assert.ok(bottom(first) < second.y, 'the incoming link reversed the regions')
    assert.ok(right(start) < outer.x || bottom(start) < outer.y, 'Start moved inside Active')
    assert.ok(g.routes[0].points.at(-1).y > second.y, 'link stops before the second region')
  })

  test('the link between two regions runs outside both on the right at ' + width, async () => {
    const g = await draw(machine([state('Pay'), state('Pack')], [link('Pay', 'Pack')], pair), width)
    const [, first, second] = g.groups
    const { points } = g.routes[0]
    const outside = Math.max(right(first), right(second))
    assert.ok(points.some((p, i) => i && p.x > outside && points[i - 1].x === p.x &&
      points[i - 1].y < bottom(first) && p.y > second.y), 'no lane down the right of both regions')
  })

  test('a split and join outside Active span the links to both regions at ' + width, async () => {
    const view = machine([
      { ...state('split', 'Split'), mark: 'fork', shape: 'square' }, state('Pay'), state('Pack'),
      { ...state('meet', 'Join'), mark: 'join', shape: 'square' },
    ], [link('split', 'Pay'), link('split', 'Pack'), link('Pay', 'meet'), link('Pack', 'meet')], pair)
    const g = await draw(view, width)
    const across = width === 1088
    const axis = across ? 'y' : 'x'
    const [outer] = g.groups
    const split = box(g, 'split'), meet = box(g, 'meet')
    if (across) assert.ok(right(split) < outer.x && right(outer) < meet.x)
    else assert.ok(bottom(split) < outer.y && bottom(outer) < meet.y)
    for (const [bar, routes, end] of [[split, g.routes.slice(0, 2), 0], [meet, g.routes.slice(2), -1]]) {
      assert.equal(across ? bar.w : bar.h, 6)
      const ports = routes.map((r) => r.points.at(end)[axis])
      if (across) {
        const [, first, second] = g.groups
        assert.ok(ports[0] > first.y && ports[0] < bottom(first), bar.id + ' misses the first region')
        assert.ok(ports[1] > second.y && ports[1] < bottom(second), bar.id + ' misses the second region')
      }
      const far = across ? bottom(bar) : right(bar)
      for (const reach of [Math.min(...ports) - bar[axis], far - Math.max(...ports)])
        assert.ok(reach >= 18 && reach <= 22, bar.id + ' extends ' + reach + ' px past its links')
    }
  })

  test('a composite state loops out and back on its right side at ' + width, async () => {
    const view = machine([state('Pay')], [link('Active', 'Active', 'retry')], [group('Active', ['Pay'])])
    const { groups: [active], routes: [{ points }] } = await draw(view, width)
    assert.equal(points[0].x, right(active))
    assert.equal(points.at(-1).x, right(active))
    assert.ok(points.length >= 4 && points.slice(1, -1).every((p) => p.x > right(active)))
  })
}

function above(part, sheet) {
  assert.ok(column(part, sheet), sheet.id + ' is off to one side')
  assert.equal(part.y - bottom(sheet), 24, sheet.id + ' above ' + part.id)
}

function beside(part, sheet) {
  assert.ok(sheet.y < bottom(part) && part.y < bottom(sheet), sheet.id + ' is on another row')
  assert.equal(Math.max(sheet.x - right(part), part.x - right(sheet)), 24, sheet.id + ' beside ' + part.id)
}

for (const [direction, width, where] of [['LR', 1088, above], ['TB', 1088, beside], ['LR', 328, beside]]) {
  test(`links meet the narrow state under or beside its five-line note in ${direction} at ${width}`,
    async () => {
      const text = 'Keep\nthe\nreceipt\nfor\nlater'
      const view = machine([state('A'), state('B'), state('C'), note('B', 1, text)],
        [link('A', 'B'), link('B', 'C')], [], direction)
      const g = await draw(view, width)
      const sheet = box(g, 'note 1')
      assert.equal(sheet.lines.length, 5)
      where(box(g, 'B'), sheet)
    })
}

for (const width of [1088, 328]) {
  test('a second note sits above the first on the same state at ' + width, async () => {
    const view = machine([state('Pay'), note('Pay'), note('Pay', 2, 'Card only')])
    const g = await draw(view, width)
    const first = box(g, 'note 1'), second = box(g, 'note 2')
    assert.ok(column(first, second) && bottom(second) < first.y)
    if (width === 1088) above(box(g, 'Pay'), first)
    else assert.equal(first.x - right(box(g, 'Pay')), 24)
  })

  test('ten states each keep their own note at ' + width, async () => {
    const states = Array.from({ length: 10 }, (_, i) => state('S' + i))
    const view = machine([...states, ...states.map(({ id }, i) => note(id, i + 1, 'Check ' + id))],
      states.slice(1).map(({ id }, i) => link(states[i].id, id)), [], 'TB')
    const g = await draw(view, width)
    for (const [i, { id }] of states.entries()) beside(box(g, id), box(g, 'note ' + (i + 1)))
  })

  test('a 200-character note wraps without stretching a short state at ' + width, async () => {
    const text = 'Send the receipt by post. '.repeat(7) + 'Keep the original.'
    assert.equal(text.length, 200)
    const view = machine([state('A'), state('Pay'), state('B'), note('Pay', 1, text)],
      [link('A', 'Pay'), link('Pay', 'B')])
    const g = await draw(view, width)
    const pay = box(g, 'Pay'), sheet = box(g, 'note 1')
    assert.ok(sheet.lines.length > 1 && g.width <= width)
    if (width === 1088) {
      assert.equal(pay.w, 84)
      above(pay, sheet)
    } else beside(pay, sheet)
  })

  test('a composite note spans the contents just under the heading at ' + width, async () => {
    const view = machine([state('Pay'), state('Pack'), note('Active')], [link('Pay', 'Pack')],
      [group('Active', ['Pay', 'Pack', 'note 1'])])
    const g = await draw(view, width)
    const [outer] = g.groups
    const sheet = box(g, 'note 1')
    assert.ok(sheet.y > outer.headingY + 5)
    for (const part of [box(g, 'Pay'), box(g, 'Pack')]) {
      assert.ok(bottom(sheet) < part.y, 'note must come before ' + part.id)
      assert.ok(sheet.x <= part.x && right(sheet) >= right(part), 'note does not span ' + part.id)
    }
  })
}

for (const [label, room] of [['Parcel ready', 96], ['Order closed', 94]]) {
  test(`a phone puts a note ${room === 96 ? 'beside' : 'below'} its state with ${room} px free`, async () => {
    const view = machine([state('A', label), note('A')], [], [
      group('Shop', []), group('Order', [], 'Shop'), group('Shipping', [], 'Order'),
      group('Parcel', ['A', 'note 1'], 'Shipping'),
    ])
    const g = await draw(view, 328)
    const part = box(g, 'A'), sheet = box(g, 'note 1')
    // Four 8 px insets and the outer 2 px margin on each side.
    assert.equal(328 - 34 - right(part) - 24, room)
    assert.ok(g.width <= 328)
    if (room === 96) {
      assert.equal(sheet.w, 96)
      beside(part, sheet)
    } else {
      assert.ok(column(part, sheet))
      assert.equal(sheet.y - bottom(part), 16)
    }
  })
}

test('a phone lane passes outside one note and leaves the state above the other', async () => {
  const view = machine([state('A'), state('B'), state('C'), note('B'), note('C', 2)],
    [link('A', 'B'), link('B', 'C'), link('C', 'A')])
  const g = await draw(view, 328)
  const first = box(g, 'note 1'), second = box(g, 'note 2'), c = box(g, 'C')
  const { points } = g.routes[2]
  assert.equal(points[0].x, right(c))
  assert.ok(column(c, second))
  assert.equal(second.y - bottom(c), 16)
  beside(box(g, 'B'), first)
  assert.ok(points.some((p, i) => i && p.x > right(first) && points[i - 1].x === p.x &&
    p.y < first.y && points[i - 1].y > bottom(first)), 'the return lane must pass outside the note')
})

test('30 states, 20 notes and 60 links in regions fit the three CPU seconds for both widths', async () => {
  const states = Array.from({ length: 30 }, (_, i) => state('S' + i))
  const notes = states.slice(0, 20).map(({ id }, i) => note(id, i + 1))
  const members = [], edges = []
  for (let i = 0; i < 30; i += 5) {
    const batch = states.slice(i, i + 5)
    members.push([...batch, ...notes.slice(i, i + 5)].map((p) => p.id))
    for (const [j, { id }] of batch.entries()) {
      edges.push(link(id, batch[(j + 1) % 5].id, 'next'), link(id, batch[(j + 2) % 5].id, 'retry'))
    }
  }
  const view = machine([...states, ...notes], edges, [group('Active', []), ...regions(...members)])
  const start = process.cpuUsage()
  const wide = await layout(view, 1088)
  const phone = await layout(view, 328)
  const { user, system } = process.cpuUsage(start)
  checked(view, wide)
  checked(view, phone)
  assert.ok(user + system <= 3_000_000, 'both layouts took ' + (user + system) / 1000 + ' ms CPU')
})
