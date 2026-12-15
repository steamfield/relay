/** Recover the acceptance graphs from the scanner independently of document grouping. */
import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { scan, stripCommands } from '../../../experiments/003/scanner.mjs'
import { layout } from '../geometry/layout.mjs'
import { SourceError } from '../contract.mjs'

function sources(path) {
  const source = readFileSync(new URL('../../../' + path + '.md', import.meta.url), 'utf8')
  return [...source.matchAll(/^```mermaid\n([\s\S]*?)^```/gm)].map((match) => match[1])
}

function graph(source, inside = {}) {
  const { nodes, edges, groups, steps, metadata, direction } = scan(source)
  const fields = (name) => metadata.filter((item) => item.name === name)
  const writes = steps.flatMap((s) => s.phases).flatMap((p) => [...p.states.values(), ...p.owners.values()])
  const shape = (node) => {
    const field = (name) => fields(name).find((item) => item.args[0] === node.id)?.args
    const states = writes.filter((w) => w.name === 'state' && w.args[0] === node.id)
    const owners = writes.filter((w) => w.name === 'owner' && w.args[0] === node.id && w.args[1] !== '-')
    return {
      ...node,
      kind: field('kind')?.[1] ?? 'service',
      subtitle: JSON.parse(field('subtitle')?.[1] ?? '""'),
      inside: inside[node.id] ?? 0,
      outside: false,
      rows: field('rows')?.slice(1) ?? [],
      status: !!states.length || fields('rows').some((m) => m.args.slice(1).includes(node.id)),
      details: states.flatMap((w) => (w.args[2] ? [JSON.parse(w.args[2])] : [])),
      owners: owners.map((w) => w.args[1]),
    }
  }
  return {
    nodes: nodes.map(shape),
    groups,
    direction,
    edges: edges.map((e) => ({ ...e, heavy: e.weight === 'thick' })),
    story: steps.length ? { steps } : null,
  }
}
const [rr, foreman, billing] = sources('Scenarios')
const [platform, orders, client] = sources('Examples/platform')
const [shop, payments, retry, intake] = sources('Examples/shop')
const [checkout] = sources('Language')
const cases = Object.entries({
  rr,
  foreman,
  billing,
  platform,
  orders,
  client,
  shop,
  payments,
  retry,
  intake,
  checkout,
})
const counts = {
  platform: { orders: 6 },
  orders: { payclient: 4 },
  shop: { orders: 3, payments: 2 },
  payments: { retry: 2 },
}

function clear(geometry, view, width) {
  const { boxes, routes, groups, height } = geometry
  const entries = new Map(boxes.map((box) => [box.id, box]))
  assert.deepEqual([...entries.keys()].sort(), view.nodes.map((n) => n.id).sort())
  assert.deepEqual(
    routes.map((r) => r.key),
    view.edges.map((e) => e.from + '>' + e.to),
  )
  assert.deepEqual(
    groups.map((g) => g.id),
    view.groups.map((g) => g.id),
  )
  if (view.nodes.length < 18 || view.story || width >= 1088) assert.equal(geometry.width, width)
  const ports = new Set()
  for (const box of boxes) {
    assert.ok(box.x >= 0 && box.y >= 0 && box.x + box.w <= geometry.width && box.y + box.h <= height)
    for (const other of boxes)
      if (box !== other)
        assert.ok(
          box.x + box.w < other.x ||
            box.y + box.h < other.y ||
            other.x + other.w < box.x ||
            other.y + other.h < box.y,
        )
  }
  for (const [i, r] of routes.entries()) {
    const { from, to, label } = view.edges[i]
    assert.equal(!!r.label, !!label)
    for (const [port, id] of [
      [r.points[0], from],
      [r.points.at(-1), to],
    ]) {
      const { x, y, w, h } = entries.get(id)
      assert.ok(port.x >= x && port.x <= x + w && port.y >= y && port.y <= y + h, r.key)
      if (view.nodes.find((n) => n.id === id).shape === 'diamond') {
        const distance = Math.abs(port.x - x - w / 2) / (w / 2) + Math.abs(port.y - y - h / 2) / (h / 2)
        assert.ok(Math.abs(distance - 1) < 1e-8)
      } else assert.ok(port.x === x || port.x === x + w || port.y === y || port.y === y + h)
      assert.ok(!ports.has(JSON.stringify(port)), r.key)
      ports.add(JSON.stringify(port))
    }
    for (const [index, a] of r.points.slice(1).entries()) {
      const b = r.points[index]
      assert.ok(a.x === b.x || a.y === b.y)
      for (const box of boxes) {
        if ((box.id === from || box.id === to) && view.nodes.find((n) => n.id === box.id).shape === 'diamond')
          continue
        assert.ok(
          Math.max(a.x, b.x) <= box.x ||
            Math.min(a.x, b.x) >= box.x + box.w ||
            Math.max(a.y, b.y) <= box.y ||
            Math.min(a.y, b.y) >= box.y + box.h,
          r.key + ' hits ' + box.id,
        )
      }
    }
  }
  for (const [i, g] of groups.entries()) {
    for (const id of view.groups[i].nodes) {
      const b = entries.get(id)
      assert.ok(b.x >= g.x && b.x + b.w <= g.x + g.w && b.y > g.headingY && b.y + b.h <= g.y + g.h)
    }
  }
}

for (const [name, source] of cases)
  for (const width of [1088, 688, 328, 288]) {
    test(name + ' at ' + width + 'px', async () => {
      const view = graph(source, counts[name])
      const geometry = await layout(view, width)
      clear(geometry, view, width)
      if (name === 'rr') {
        const callers = geometry.boxes.filter((b) => view.groups[0].nodes.includes(b.id))
        assert.deepEqual(
          callers.sort((a, b) => a.y - b.y).map((c) => c.id),
          ['one', 'two', 'three', 'four'],
        )
        const machine = geometry.boxes.find((b) => b.id === 'linux')
        assert.ok(machine.ownerY > machine.detailY && machine.ownerY <= machine.h - 12)
        assert.deepEqual(
          machine.ownerLines.map((o) => o.lines.join(' ')),
          ['Free', 'Locked by Agent 1', 'Locked by Agent 3'],
        )
      }
    })
  }

test('unsupported slot produces a recoverable diagnostic', async () => {
  for (const width of [null, NaN, 287, 1121, 320.8]) await assert.rejects(layout(graph(shop), width), SourceError)
})

function crossings(geometry) {
  const spans = geometry.routes.flatMap((r) =>
    r.points.slice(1).map((b, i) => ({ key: r.key, a: r.points[i], b })),
  )
  return spans
    .filter((s) => s.a.x === s.b.x)
    .flatMap(({ key, a, b }) =>
      spans
        .filter(({ a: c, b: d }) => c.y === d.y && (a.x - c.x) * (a.x - d.x) < 0 && (c.y - a.y) * (c.y - b.y) < 0)
        .map((other) => [key, other.key]),
    )
}

test('the dense map clears group captions, keeps separate cache ports and preserves the return', async () => {
  const view = graph(platform, counts.platform)
  for (const width of [1088, 688]) {
    const g = await layout(view, width)
    assert.equal(g.width, width)
    assert.deepEqual(crossings(g), [])
    for (const group of g.groups) {
      assert.ok(group.headingX >= group.x && group.headingX + group.headingWidth <= group.x + group.w)
      for (const route of g.routes)
        for (const [i, p] of route.points.slice(1).entries()) {
          const prev = route.points[i]
          assert.ok(
            Math.max(p.x, prev.x) <= group.headingX - 6 ||
              Math.min(p.x, prev.x) >= group.headingX + group.headingWidth + 6 ||
              Math.max(p.y, prev.y) < group.headingY - 14 ||
              Math.min(p.y, prev.y) > group.headingY + 5,
          )
        }
    }
    const byKey = (key) => g.routes.find((r) => r.key === key)
    assert.notDeepEqual(byKey('search>cache').points.at(-1), byKey('catalog>cache').points.at(-1))
    assert.ok(byKey('notify>events').label)
    assert.notDeepEqual(byKey('events>notify').points, byKey('notify>events').points.toReversed())
    assert.deepEqual(await layout(view, width), g)
  }
})

test('plain and annotated decisions keep the bypass name near the choice', async () => {
  for (const source of [billing, stripCommands(billing)])
    for (const width of [288, 1088]) {
      const view = graph(source)
      const g = await layout(view, width)
      clear(g, view, width)
      const decision = g.boxes.find((b) => b.id === 'lookup')
      assert.deepEqual(decision.lines, ['Already', 'stored?'])
      for (const route of g.routes.filter((r) => r.key.startsWith('lookup>'))) {
        assert.ok(route.label.y <= decision.y + decision.h + 60)
      }
    }
})

test('the reordered, translated and extended map still contains every authored route', async () => {
  const { VARIANTS } = await import('../../../experiments/001/src/fixtures.mjs')
  const base = graph(platform, counts.platform)
  for (const variant of [VARIANTS.reversed, VARIANTS.translated, VARIANTS.addedWorker]) {
    const changed = variant({
      ...base,
      nodes: new Map(base.nodes.map((n) => [n.id, n])),
      groups: base.groups.map((g) => ({ ...g, members: g.nodes })),
    })
    const view = {
      ...base,
      nodes: [...changed.nodes.values()].map((n) => ({ owners: [], details: [], rows: [], inside: 0, ...n })),
      edges: changed.edges.map((e) => ({ ...e, label: e.label ?? '' })),
      groups: changed.groups.map((g) => ({ ...g, nodes: g.members })),
    }
    for (const width of [1088, 688]) clear(await layout(view, width), view, width)
  }
})

test('board ports follow workers and long labels stay complete at phone width', async () => {
  const view = graph(foreman)
  const wide = await layout(view, 1088)
  const board = wide.boxes.find((b) => b.id === 'board')
  for (const row of board.rows) {
    const edge = wide.routes.find((r) => r.key === 'board>' + row.id)
    assert.equal(edge.points[0].y, board.y + row.y + row.h / 2)
  }
  const name = 'idempotency-key-reconciliation-worker-eu-west-1'
  view.nodes.find((n) => n.id === 'commands').label = name
  const phone = await layout(view, 288)
  clear(phone, view, 288)
  assert.equal(phone.boxes.find((b) => b.id === 'commands').lines.join(''), name)
  assert.equal(phone.boxes.find((b) => b.id === 'board').rows[1].lines.join(''), name)
})

test('right to left and bottom up place terminals at the authored ends', async () => {
  for (const [direction, axis] of [
    ['RL', 'x'],
    ['BT', 'y'],
  ]) {
    const view = graph('flowchart ' + direction + '\n a --> b')
    const g = await layout(view, 1088)
    clear(g, view, 1088)
    assert.ok(g.routes[0].points[0][axis] > g.routes[0].points.at(-1)[axis])
  }
})
