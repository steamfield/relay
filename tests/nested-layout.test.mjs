/** Handwritten views keep the layout contract independent of the Mermaid reader. */
import assert from 'node:assert/strict'
import test from 'node:test'
import { layout } from '@steamfield/relay/layout'
import { value } from './fixtures.mjs'
import { clear } from './geometry.mjs'
import { scene } from './nested-fixtures.mjs'

const { path, title, summary, direction, nodes, groups, edges, story } = scene
const shop = { path, title, summary, direction, nodes, groups, edges, story }
const group = (id, nodes, parent) => ({ id, label: id, nodes, inside: null, ...(parent && { parent }) })
const link = (from, to, id = from + '>' + to) => ({ ...edges[0], id, from, to })
const byId = (items, id) => items.find((item) => item.id === id)
const right = (b) => b.x + b.w
const bottom = (b) => b.y + b.h
const apart = (a, b) => right(a) < b.x || right(b) < a.x || bottom(a) < b.y || bottom(b) < a.y

function graph(ids, groups, edges) {
  const nodes = ids.map((id) => ({
    ...shop.nodes[0], id, label: id, group: groups.find((g) => g.nodes.includes(id))?.id ?? null,
  }))
  return { ...shop, nodes, groups, edges, story: null }
}

async function draw(view, width) {
  const g = value(await layout(view, width))
  assert.equal(g.width, width)
  assert.deepEqual(g.boxes.map((b) => b.id).sort(), view.nodes.map((n) => n.id).sort())
  assert.deepEqual(g.groups.map((b) => b.id), view.groups.map((b) => b.id))
  assert.deepEqual(g.routes.map((r) => r.key), view.edges.map((e) => e.id))
  for (const b of [...g.boxes, ...g.groups]) {
    assert.ok(b.w > 0 && b.h > 0 && b.x >= 0 && b.y >= 0 && right(b) <= width && bottom(b) <= g.height, b.id)
  }
  for (const [i, a] of g.boxes.entries()) {
    for (const b of g.boxes.slice(i + 1)) assert.ok(apart(a, b), a.id + ' overlaps ' + b.id)
  }
  for (const { points, key } of g.routes) {
    assert.ok(points.length >= 2, key)
    for (const p of points) assert.ok(p.x >= 0 && p.x <= width && p.y >= 0 && p.y <= g.height, key)
  }
  return g
}

function contained(view, drawing, inset = 0, top = 0) {
  const { boxes, groups } = drawing
  for (const { id, nodes } of view.groups) {
    const outer = byId(groups, id)
    const children = view.groups.filter((g) => g.parent === id).map((g) => byId(groups, g.id))
    for (const b of [...nodes.map((n) => byId(boxes, n)), ...children]) {
      assert.ok(
        b.x >= outer.x + inset && right(b) <= right(outer) - inset &&
          b.y >= outer.y + top && bottom(b) <= bottom(outer) - inset,
        b.id + ' needs room inside ' + id,
      )
    }
  }
}

function clearHeadings({ groups, boxes, routes }) {
  for (const g of groups) {
    const text = { x: g.headingX, y: g.headingY - 14, w: g.headingWidth, h: 19 }
    assert.ok(text.w > 0 && text.x >= g.x && right(text) <= right(g), g.id)
    assert.ok(text.y >= g.y && bottom(text) <= bottom(g), g.id)
    for (const b of boxes) assert.ok(apart(text, b), g.id + ' touches ' + b.id)
    for (const { key, points } of routes) {
      for (const [i, b] of points.slice(1).entries()) {
        const a = points[i]
        const x = Math.min(a.x, b.x)
        const y = Math.min(a.y, b.y)
        const segment = { x, y, w: Math.abs(a.x - b.x), h: Math.abs(a.y - b.y) }
        assert.ok(apart(text, segment), g.id + ' touches ' + key)
      }
    }
  }
}

function onOutline(box, p) {
  const distances = [p.x - box.x, right(box) - p.x, p.y - box.y, bottom(box) - p.y]
  assert.equal(Math.min(...distances), 0, 'detached from ' + box.id)
}

const four = graph(
  ['Web', 'API', 'Store', 'Queue'],
  [
    group('Cloud', []),
    group('Region', ['Web'], 'Cloud'),
    group('Shop', ['API'], 'Region'),
    group('Data', ['Store', 'Queue'], 'Shop'),
  ],
  [link('Web', 'API'), link('API', 'Store'), link('Store', 'Queue')],
)

for (const [width, inset, top] of [[1088, 24, 40], [328, 8, 32], [288, 8, 32]]) {
  test('parts and groups have room on all four levels at ' + width, async () => {
    const g = await draw(four, width)
    contained(four, g, inset, top)
    clearHeadings(g)
    for (const b of g.groups) assert.deepEqual([b.headingX - b.x, b.headingY - b.y], [12, 21])
    if (width === 328) {
      assert.deepEqual(g.groups.slice(0, 3).map((b) => b.w), [316, 300, 284])
      assert.ok(g.groups[3].w >= 232)
    }
  })

  test('outside links stop at the outer and inner outlines at ' + width, async () => {
    const g = await draw(shop, width)
    contained(shop, g, inset, top)
    for (const i of [0, 2]) {
      const { from, to } = edges[i]
      const { points } = g.routes[i]
      onOutline(byId(g.boxes, from), points[0])
      onOutline(byId(g.groups, to), points.at(-1))
    }
    clearHeadings(g)
  })

  test('links entering three levels pass clear of each heading at ' + width, async () => {
    const view = graph(
      ['Web', 'Mail', 'API', 'DB'],
      [group('Cloud', ['Mail']), group('Region', ['API'], 'Cloud'), group('Data', ['DB'], 'Region')],
      [link('Web', 'DB'), link('API', 'DB')],
    )
    const g = await draw(view, width)
    contained(view, g, inset, top)
    if (width === 1088) clear(view, g)
    else clearHeadings(g)
  })

  test('a member links straight to the nearest side of its own group at ' + width, async () => {
    const view = graph(['API'], [group('Shop', ['API'])], [link('API', 'Shop')])
    const g = await draw(view, width)
    clearHeadings(g)
    const { boxes: [part], groups: [own], routes: [route] } = g
    assert.equal(route.points.length, 2)
    const [a, b] = route.points
    onOutline(part, a)
    onOutline(own, b)
    assert.ok(a.x === b.x || a.y === b.y)
    const gaps = [part.x - own.x, right(own) - right(part), part.y - own.y, bottom(own) - bottom(part)]
    assert.equal(Math.hypot(a.x - b.x, a.y - b.y), Math.min(...gaps))
  })

  test('two links between groups have separate ports on both outlines at ' + width, async () => {
    const view = peers()
    const g = await draw(view, width)
    contained(view, g, inset, top)
    const [, a, b] = g.groups
    assert.ok(apart(a, b))
    for (const { points } of g.routes) {
      onOutline(a, points[0])
      onOutline(b, points.at(-1))
    }
    for (const end of [0, -1]) assert.notDeepEqual(g.routes[0].points.at(end), g.routes[1].points.at(end))
    clearHeadings(g)
  })

  test('a wide heading fits over a round part in an inner group at ' + width, async () => {
    const view = graph(['Go', 'API'], [group('App', ['API']), group('Jobs', ['Go'], 'App')], [])
    view.groups[1].label = 'Background processing'
    view.nodes[0].shape = 'circle'
    const g = await draw(view, width)
    const circle = byId(g.boxes, 'Go')
    assert.equal(circle.w, circle.h)
    assert.ok(g.groups[1].headingWidth > circle.w)
    contained(view, g, inset, top)
    clearHeadings(g)
  })
}

function peers() {
  return graph(
    ['Cart', 'Store'],
    [group('Cloud', []), group('Shop', ['Cart'], 'Cloud'), group('Data', ['Store'], 'Cloud')],
    [link('Shop', 'Data'), link('Shop', 'Data', 'Shop>Data#2')],
  )
}

test('six groups fit at 288 even with interleaved members four levels deep', async () => {
  const view = graph(
    ['Web', 'DB', 'Jobs', 'API', 'Cache', 'Mail'],
    [
      ...four.groups.slice(0, 3),
      group('Data', ['DB', 'Cache'], 'Shop'),
      group('Work', ['Jobs'], 'Shop'),
      group('Outbox', ['Mail'], 'Region'),
    ],
    [link('Web', 'DB'), link('DB', 'Jobs'), link('Jobs', 'API'), link('API', 'Cache'), link('Cache', 'Mail')],
  )
  const g = await draw(view, 288)
  contained(view, g, 8, 32)
  clearHeadings(g)
  const [, , app, data, work, outbox] = g.groups
  assert.ok(apart(data, work) && apart(app, outbox))
})

test('the send to Backend puts Order on the shop link for its step', async () => {
  const { routes } = await draw(shop, 1088)
  const [order] = routes[0].messages
  assert.equal(order.step, 'order')
  assert.equal(order.lines.at(-1), 'Order')
  assert.ok(!order.lines.join(' ').includes('undefined'))
})

test('a send too wide for a phone lane names both groups below the drawing', async () => {
  const view = peers()
  view.groups[1].label = 'Storefront'
  view.groups[2].label = 'Storage'
  view.story = structuredClone(story)
  const step = view.story.steps[0]
  step.checkpoint = { Cart: step.checkpoint.shop, Store: step.checkpoint.api }
  const label = 'W'.repeat(40)
  Object.assign(step.timed[0].transfers[0], { key: 'Shop>Data', from: 'Shop', to: 'Data', label })
  const { routes } = await draw(view, 288)
  const [note] = routes[0].messages
  assert.equal(note.step, 'order')
  assert.equal(note.lines.join('').replaceAll(' ', ''), 'Storefront→Storage' + label)
})

for (const crossed of [false, true]) {
  const name = crossed ? 'a crossing keeps the view direction' : 'an isolated inner group reads top to bottom'
  test(name, async () => {
    const view = graph(
      ['Shop', 'Web', 'API', 'DB'],
      [group('Cloud', ['Shop', 'Web']), group('Data', ['API', 'DB'], 'Cloud')],
      [link('Shop', 'Web'), link('API', 'DB')],
    )
    // The resolved view drops a local direction when a link crosses the boundary.
    if (crossed) view.edges.push(link('Web', 'API'))
    else view.groups[1].direction = 'TB'
    const g = await draw(view, 1088)
    const [store, web, api, db] = view.nodes.map(({ id }) => byId(g.boxes, id))
    assert.ok(right(store) < web.x)
    if (crossed) assert.ok(right(api) < db.x)
    else assert.ok(bottom(api) < db.y)
  })
}

// A centered pair of 48 px plates. Their gap is 20 inside Data, otherwise 88 wide or 36 on the phone.
for (const [width, grouped, x, w, gap, secondWidth, frame] of [
  [1088, false, 352, 148, 88, 148],
  [328, false, 60, 87, 36, 84],
  [1088, true, 386, 148, 20, 148, [372, 344, 384]],
  [328, true, 68, 87, 20, 84, [58, 211, 70]],
]) {
  test((grouped ? 'one flat group' : 'an ungrouped pair') + ' keeps its geometry at ' + width, async () => {
    const view = graph(['orders', 'cache'], grouped ? [group('data', ['orders', 'cache'])] : [], [edges[1]])
    view.nodes[0].label = 'Orders'
    view.nodes[1].label = 'Cache'
    if (grouped) view.groups[0].label = 'Data'
    const g = await draw(view, width)
    const y = grouped ? 48 : 12
    assert.equal(g.height, grouped ? 122 : 72)
    assert.deepEqual(g.boxes, ['Orders', 'Cache'].map((line, i) => ({
      id: line.toLowerCase(), x: i ? x + w + gap : x, y, w: i ? secondWidth : w, h: 48,
      lines: [line], subtitle: [], detailY: 44, details: [], rows: [], titleY: 29,
    })))
    assert.deepEqual(g.groups, grouped ? [{
      id: 'data', x: frame[0], y: 12, w: frame[1], h: 98, headingX: frame[2], headingY: 31, headingWidth: 36,
    }] : [])
    assert.deepEqual(g.routes, [{
      key: 'orders>cache', label: null, distances: [0, gap],
      points: [{ x: x + w, y: y + 24 }, { x: x + w + gap, y: y + 24 }],
    }])
  })
}

function randomGraph(seed) {
  let state = Math.imul(seed, 0x9e3779b1)
  function pick(n) {
    state = (Math.imul(1664525, state) + 1013904223) >>> 0
    return Math.floor(state * n / 2 ** 32)
  }
  const dense = seed % 10 === 0
  const count = dense ? 24 : 6 + pick(9)
  const ids = Array.from({ length: count }, (_, i) => 'n' + i)
  const groups = []
  const depth = dense ? 4 : 2 + pick(3)
  const total = dense ? 6 : depth + pick(7 - depth)
  for (let i = 0; i < total; i++) {
    const parent = i < depth ? i - 1 : pick(depth - 1)
    groups.push(group('g' + i, [ids[i]], groups[parent]?.id))
  }
  for (const id of ids.slice(total)) groups[pick(total + 1)]?.nodes.push(id)
  const edges = new Map()
  const links = dense ? 40 : count + pick(count)
  while (edges.size < links) {
    const a = pick(count)
    const b = (a + 1 + pick(count - 1)) % count
    const edge = link(ids[a], ids[b])
    edges.set(edge.id, edge)
  }
  return graph(ids, groups, [...edges.values()])
}

for (let seed = 1; seed <= 50; seed++) {
  const width = [1088, 328, 288][seed % 3]
  test('grouped parts fit without overlap at ' + width + ', seed ' + seed, async () => {
    try {
      const view = randomGraph(seed)
      const g = await draw(view, width)
      contained(view, g)
    } catch (error) {
      throw new Error('seed ' + seed + ' at ' + width + ' px: ' + error.message, { cause: error })
    }
  })
}
