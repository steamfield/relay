/** Exercise the package boundary on reference views and new author graphs. */
import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { layout } from 'relay-diagrams/layout'
import { parse } from 'relay-diagrams/source'
import { compileDocument } from 'relay-diagrams/markdown'
import { clear } from './geometry.mjs'

function unwrap(result) {
  assert.equal(result.ok, true, JSON.stringify(result.diagnostics))
  return result.value
}
const graph = (body) => unwrap(parse('flowchart LR\n' + body))
const document = (name) =>
  unwrap(compileDocument(readFileSync(new URL('../' + name + '.md', import.meta.url), 'utf8'), { strict: true }))
const {
  roots: [{ views: platform }],
} = document('Examples/platform')
const {
  roots: [{ views: shop }],
} = document('Examples/shop')
const { roots } = document('Scenarios')
const [rr, foreman, billing] = roots.map((root) => root.views[0])
const checkout = unwrap(
  parse(readFileSync(new URL('../Language.md', import.meta.url), 'utf8').match(/^```mermaid\n([\s\S]*?)^```/m)[1]),
)
const reference = {
  rr,
  foreman,
  billing,
  checkout,
  platform: platform[0],
  orders: platform[1],
  client: platform[2],
  shop: shop[0],
  payments: shop[1],
  retries: shop[2],
  intake: shop[3],
}

for (const [name, view] of Object.entries(reference))
  for (const width of [1088, 688, 328, 288]) {
    test(name + ' keeps every route independently traceable at ' + width, async () => {
      const geometry = unwrap(await layout(view, width))
      assert.ok(geometry.solves <= 5)
      if (name === 'platform' && width < 688) assert.ok(geometry.width > width)
      else assert.equal(geometry.width, width)
      clear(view, geometry)
      assert.equal(JSON.stringify(unwrap(await layout(view, width))), JSON.stringify(geometry))
    })
  }

const plain = Object.fromEntries(
  [
    ['rr', 0],
    ['foreman', 1],
    ['billing', 2],
  ].map(([name, at]) => {
    const source = [...readFileSync(new URL('../Scenarios.md', import.meta.url), 'utf8').matchAll(/^```mermaid\n([\s\S]*?)^```/gm)][at][1]
    return [name, unwrap(parse(source.replace(/^\s*%%@.*$/gm, '').trim()))]
  }),
)

for (const [name, view] of Object.entries(plain))
  for (const width of [1088, 688, 328, 288]) {
    test(name + ' without its story fits and keeps every route traceable at ' + width, async () => {
      assert.ok(!view.story)
      const geometry = unwrap(await layout(view, width))
      assert.ok(geometry.solves <= 5)
      assert.equal(geometry.width, width)
      clear(view, geometry)
    })
  }

test('a plain phone drawing breaks a word only when it would otherwise not fit', async () => {
  const view = graph('a[Scheduler] --> b[Reconciliation job]\nb --> c[Payment gateway]\nb --> d[Orders API]\ne[Order store] -->|reads| f[Cache]')
  const g = unwrap(await layout(view, 328))
  assert.equal(g.width, 328)
  clear(view, g)
})

test('a reply does not collapse the branches of a plain phone drawing into one column', async () => {
  const view = unwrap(parse('flowchart TB\na[Browser] --> b[Orders API]\nb --> c[Order store]\nb --> d[Payment service]\nb --> e[Audit service]\nd --> b'))
  const g = unwrap(await layout(view, 328))
  assert.equal(g.width, 328)
  clear(view, g)
  const [store, payment, audit] = ['c', 'd', 'e'].map((id) => g.boxes.find((box) => box.id === id))
  const beside = (a, b) => (a.x + a.w < b.x || b.x + b.w < a.x) && a.y < b.y + b.h && b.y < a.y + a.h
  assert.ok(beside(store, payment) || beside(payment, audit) || beside(store, audit))
})

test('a decision keeps a long word whole', async () => {
  const view = unwrap(parse('flowchart TB\na[Checkout] --> b{Authenticated?}\nb -->|yes| c[Orders]\nb -->|no| d[Login]'))
  for (const width of [1088, 328])
    assert.deepEqual(unwrap(await layout(view, width)).boxes.find((box) => box.id === 'b').lines, ['Authenticated?'])
})

test('a long decision name splits before the drawing gives up its direction', async () => {
  const view = graph('a[Orders API] --> b{Authorized?}\nb --> c[Browser]\nc --> d{Authenticated?}\nd -->|reads| e[Cache]\nd --> f[Login]')
  const g = unwrap(await layout(view, 1088))
  clear(view, g)
  for (const { from, to } of view.edges) {
    const [a, b] = [from, to].map((id) => g.boxes.find((box) => box.id === id))
    assert.ok(a.x + a.w < b.x, from + ' to ' + to)
  }
})

test('a long decision name splits before the branches of a phone drawing are stacked', async () => {
  const view = unwrap(parse('flowchart TB\na[Browser] --> b{Authenticated?}\na --> c[Cache]\na --> d[Login]'))
  const g = unwrap(await layout(view, 328))
  assert.equal(g.width, 328)
  clear(view, g)
  assert.ok(new Set(g.boxes.map((box) => box.x + box.w / 2)).size > 1)
})

test('plain phone drawings keep the authored direction and set branches side by side', async () => {
  for (const width of [328, 288]) {
    const hosts = unwrap(await layout(plain.rr, width))
    for (const { from, to } of plain.rr.edges) {
      const [a, b] = [from, to].map((id) => hosts.boxes.find((box) => box.id === id))
      assert.ok(b.x > a.x + a.w, from + ' to ' + to + ' at ' + width)
    }
    const bill = unwrap(await layout(plain.billing, width))
    const [archive, audit] = ['Archive', 'Audit service'].map((label) =>
      bill.boxes.find((box) => box.id === plain.billing.nodes.find((n) => n.label === label).id),
    )
    assert.ok(archive.x + archive.w < audit.x && archive.y < audit.y + audit.h && audit.y < archive.y + archive.h)
  }
})

test('a direct entrance into a group clears the heading on phones', async () => {
  const view = graph('subgraph cluster[Services]\nb --> c\nend\na --> b')
  const g = unwrap(await layout(view, 288))
  assert.equal(g.width, 288)
  clear(view, g)
})

test('a crowded source has an independent port for each of eight destinations', async () => {
  const view = graph(Array.from('bcdefghi', (id) => 'a --> ' + id).join('\n'))
  const g = unwrap(await layout(view, 288))
  assert.equal(g.width, 288)
  clear(view, g)
})

test('replies, cycles and disconnected peers retain their source identities', async () => {
  const view = graph('a --> b\nb --> a\nb --> c\nc --> a\nisolated[Check manifest]')
  for (const width of [1088, 288]) clear(view, unwrap(await layout(view, width)))
})

for (const [direction, axis] of [
  ['RL', 'x'],
  ['BT', 'y'],
])
  for (const width of [1088, 328])
    test(direction + ' reverses the positions of source and target at ' + width, async () => {
      const view = unwrap(parse('flowchart ' + direction + '\n a --> b'))
      const g = unwrap(await layout(view, width))
      clear(view, g)
      assert.ok(g.routes[0].points[0][axis] > g.routes[0].points.at(-1)[axis])
    })

test('layout rejects two different links with one ID', async () => {
  const view = structuredClone(graph('a --> b --> c'))
  view.edges[0].id = view.edges[1].id = 'pay'
  const placed = await layout(view, 328)
  assert.deepEqual(placed.diagnostics, [{
    code: 'E_LAYOUT',
    severity: 'error',
    range: view.range,
    message: 'Invalid duplicate edge for layout.',
    repair: 'Use a resolved Relay view and its measured state inventory.',
  }])
})

test('a layout error points at the link it is about, whatever the link is called', async () => {
  const pairs = [0, 1, 2, 3].flatMap((to) => [1, 2, 3, 4].filter((from) => from > to).map((from) => [from, to]))
  const links = pairs.map(([from, to]) => `n${from} -->|wwwwwwwwwwww| n${to}`)
  const view = structuredClone(graph(links.join('\n')))
  view.edges[0].id = 'pay'
  const [problem] = (await layout(view, 500)).diagnostics
  assert.equal(problem.message, 'The label on pay has no clear space.')
  assert.deepEqual(problem.range, view.edges[0].range)
})

test('the layout entry rejects invalid slots and malformed inventories', async () => {
  for (const width of [null, undefined, NaN, Infinity, 287, 1121, '328', 320.8]) {
    assert.deepEqual(await layout({ ...rr, range: undefined }, width), {
      ok: false,
      diagnostics: [
        {
          code: 'E_LAYOUT',
          message: 'The article width is outside the supported range.',
          repair: 'Use a whole number from 288 to 1120 pixels.',
          severity: 'error',
        },
      ],
    })
  }
  for (const view of [null, '', false, {}, { ...rr, nodes: [] }, { ...rr, direction: 'Z' }]) {
    assert.deepEqual(await layout(view, 328), {
      ok: false,
      diagnostics: [
        {
          code: 'E_LAYOUT',
          message: 'Invalid graph for layout.',
          repair: 'Use a resolved Relay view and its measured state inventory.',
          severity: 'error',
          ...(view?.range && { range: view.range }),
        },
      ],
    })
  }
})

test('the three simultaneous lock requests use ordered independent lanes with room for later locks', async () => {
  const g = unwrap(await layout(rr, 1088))
  const agents = g.boxes.filter((b) => rr.groups[0].nodes.includes(b.id)).sort((a, b) => a.y - b.y)
  assert.deepEqual(
    agents.map((b) => b.id),
    ['one', 'two', 'three', 'four'],
  )
  const machine = g.boxes.find((b) => b.id === 'linux')
  assert.ok(machine.detailY < machine.ownerY && machine.ownerY <= machine.h - 12)
  assert.deepEqual(
    machine.ownerLines.map((o) => o.lines.join(' ')),
    ['Free', 'Locked by Agent 1', 'Locked by Agent 3'],
  )
  const requests = g.routes.filter((r) => r.key.startsWith('one>'))
  assert.deepEqual(
    requests.map((r) => r.key),
    ['one>mini', 'one>linux', 'one>spare'],
  )
  const midpoints = requests.map((r) => {
    const d = r.distances.at(-1) / 2
    const i = r.distances.findIndex((v) => v >= d)
    const a = r.points[i - 1],
      b = r.points[i]
    const f = (d - r.distances[i - 1]) / (r.distances[i] - r.distances[i - 1])
    return [a.x + (b.x - a.x) * f, a.y + (b.y - a.y) * f]
  })
  for (const [i, [x, y]] of midpoints.entries())
    for (const [u, v] of midpoints.slice(i + 1)) assert.ok(Math.hypot(u - x, v - y) >= 7)
})

test('worker names remain whole after wrapping in six rows, with wide ports aligned to rows', async () => {
  const name = 'idempotency-key-reconciliation-worker-eu-west-1'
  const view = graph(
    'a --> b\na --> c[' +
      name +
      ']\na --> d\na --> e\na --> f\na --> g\n%%@relay 1\n%%@rows a b c d e f g\n%%@step run "Run"\n%%@state g waiting "Pending"',
  )
  const wide = unwrap(await layout(view, 1088))
  const board = wide.boxes.find((b) => b.id === 'a')
  assert.deepEqual(
    board.rows.map((row) => row.id),
    ['b', 'c', 'd', 'e', 'f', 'g'],
  )
  for (const row of board.rows) {
    const route = wide.routes.find((r) => r.key === 'a>' + row.id)
    assert.equal(route.points[0].y, board.y + row.y + row.h / 2)
  }
  const phone = unwrap(await layout(view, 288))
  clear(view, phone)
  assert.equal(phone.boxes.find((b) => b.id === 'c').lines.join(''), name)
  assert.equal(phone.boxes.find((b) => b.id === 'a').rows[1].lines.join(''), name)
})

test('a decision keeps branch labels next to the two exits, including the bypass', async () => {
  for (const width of [288, 1088]) {
    const g = unwrap(await layout(billing, width))
    const lookup = g.boxes.find((b) => b.id === 'lookup')
    assert.deepEqual(lookup.lines, ['Already', 'stored?'])
    for (const route of g.routes.filter((r) => r.key.startsWith('lookup>'))) {
      assert.ok(route.label.y <= lookup.y + lookup.h + 60)
    }
  }
})

test('an unresolved role, member status or connector cannot be measured as a valid part', async () => {
  const sample = graph('a --> b')
  for (const [key, value, what] of [
    ['kind', 'device', 'part'],
    ['status', 'idle', 'part'],
    ['shape', 'ellipse', 'part'],
    ['weight', 'bold', 'edge'],
    ['style', 'curved', 'edge'],
  ]) {
    const view = structuredClone(sample)
    const target = what === 'part' ? view.nodes[0] : view.edges[0]
    target[key] = value
    assert.deepEqual(await layout(view, 328), {
      ok: false,
      diagnostics: [
        {
          code: 'E_LAYOUT',
          severity: 'error',
          range: sample.range,
          message: 'Invalid ' + what + ' for layout.',
          repair: 'Use a resolved Relay view and its measured state inventory.',
        },
      ],
    })
  }
})

test('a narrow column widens for a whole word when its rank has room', async () => {
  const view = graph(
    'readers[Subscribers] --> edge(Podcast player)\nedge --> audio[(Episodes)]\nedge --> progress[Listening history]',
  )
  const geometry = unwrap(await layout(view, 288))
  assert.deepEqual(geometry.boxes.find((b) => b.id === 'readers').lines, ['Subscribers'])
  assert.ok(geometry.width <= 288)
})

test('a self-link keeps siblings of different sizes aligned in one column', async () => {
  const view = structuredClone(graph('a[Shop] --> b[Bank]\na --> c[Customer support desk]'))
  view.edges.push({ ...view.edges[0], id: 'retry', to: 'a' })
  const g = unwrap(await layout(view, 1088))
  clear(view, g)
  const [bank, support] = ['b', 'c'].map((id) => g.boxes.find((box) => box.id === id))
  assert.equal(bank.x, support.x)
  assert.equal(bank.w, support.w)
})

function boardWithLoop(label) {
  const view = structuredClone(graph(
    'a[Board] --> b[Job]\na --> c[Queue]\n%%@relay 1\n%%@rows a b c\n' +
      '%%@step run "Run"\n%%@state b waiting "Pending"',
  ))
  view.edges.push({ ...view.edges[0], id: 'retry', to: 'a', label })
  return view
}

test('a phone keeps separate loop ports on a status board and a part that opens', async () => {
  const view = boardWithLoop('retry')
  view.nodes.find((n) => n.id === 'c').inside = 2
  view.edges.push({ ...view.edges[1], id: 'check', from: 'c', label: 'check' })
  const g = unwrap(await layout(view, 328))
  assert.equal(g.width, 328)
  clear(view, g)
})

test('a loop label too wide for the phone identifies its link', async () => {
  const view = boardWithLoop('W'.repeat(40))
  const [problem] = (await layout(view, 328)).diagnostics
  assert.equal(problem.code, 'E_LAYOUT')
  assert.equal(problem.message, 'The label on retry has no clear space.')
  assert.deepEqual(problem.range, view.edges.at(-1).range)
})

test('a labeled loop beside three labeled links in a group fits a phone', async () => {
  const view = structuredClone(graph('subgraph money[Money]\na[Shop] -->|charge| b[Bank]\nend\nb --> c[Ledger]'))
  const [charge] = view.edges
  view.edges.push(
    { ...charge, id: 'refund', label: 'refund' },
    { ...charge, id: 'check', label: 'check' },
    { ...charge, id: 'retry', to: 'a', label: 'again' },
  )
  const g = unwrap(await layout(view, 328))
  assert.equal(g.width, 328)
  clear(view, g)
})
