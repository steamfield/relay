/** Exercise the package boundary on reference views and new author graphs. */
import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { layout } from '@steamfield/relay/layout'
import { parse } from '@steamfield/relay/source'
import { compileDocument } from '@steamfield/relay/markdown'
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
      if (name === 'platform') {
        assert.ok(boxOf(geometry, 'events').y < boxOf(geometry, 'notify').y)
        assert.equal(geometry.width, Math.max(width, 824))
      } else assert.equal(geometry.width, width)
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

test('a word a little too long for its part takes some of the padding instead of breaking', async () => {
  const view = graph('tables[(Report tables)] --> dashboards[Dashboards]\ntables --> alerts[Stock alerts]\ntables --> finance[Finance export]')
  const { boxes } = unwrap(await layout(view, 288))
  assert.deepEqual(boxes.find(({ id }) => id === 'dashboards').lines, ['Dashboards'])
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

for (const width of [1088, 328])
  test('the main route comes before both retries at ' + width, async () => {
    const view = unwrap(parse('flowchart TB\na --> b --> c --> d --> b\nd --> e --> b'))
    const drawing = unwrap(await layout(view, width))
    clear(view, drawing)
    for (const [from, to] of ['ab', 'bc', 'cd', 'de'])
      assert.ok(boxOf(drawing, from).y < boxOf(drawing, to).y, from + ' before ' + to)
  })

for (const body of ['a --> b --> c --> a', 'a --> a', 'a --> b --> a\nc --> d --> c'])
  test('layout is repeatable without an entry for ' + body.replace('\n', ' and '), async () => {
    const view = graph(body)
    const drawing = unwrap(await layout(view, 1088))
    clear(view, drawing)
    assert.deepEqual(unwrap(await layout(view, 1088)), drawing)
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
  view.nodes.find((n) => n.id === 'c').inside = { type: 'flowchart', count: 2 }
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

const long = 'Sends the order with its lines, the address and how the customer wants to pay it'
/** The same graph with this text on its last link. */
function withText(body, label) {
  const view = structuredClone(graph(body))
  view.edges.at(-1).label = label
  return view
}
const boxOf = (g, id) => g.boxes.find((box) => box.id === id)

test('a name with a break takes the room of its longest line', async () => {
  const width = async (name) => boxOf(unwrap(await layout(graph(`a["${name}"] --> b`), 1088)), 'a').w
  assert.equal(await width('Payment service<br/>and refund desk'), await width('Payment service'))
  assert.ok((await width('Payment service and refund desk')) > (await width('Payment service')))
})

test('a name of eleven lines fits, and each keeps its place', async () => {
  const lines = Array.from({ length: 11 }, (_, i) => 'Line ' + i)
  for (const width of [1088, 328]) {
    const box = boxOf(unwrap(await layout(graph(`a["${lines.join('<br/>')}"] --> b`), width)), 'a')
    assert.deepEqual(box.lines, lines)
    assert.ok(box.titleY + 20 * 10 < box.h)
  }
})

test('link text of 40 characters stays on one line, and longer text wraps to at most five', async () => {
  const label = async (text, width) => unwrap(await layout(withText('a --> b', text), width)).routes[0].label
  assert.equal((await label(long.slice(0, 40).trim(), 1088)).lines, undefined)
  for (const text of [long, 'W'.repeat(80), 'one\ntwo\nthree\nfour\nfive'])
    for (const width of [1088, 720]) {
      const { lines } = await label(text, width)
      assert.ok(lines.length > 1 && lines.length <= 5, String(lines.length))
      assert.equal(lines.join('').replace(/\s/g, ''), text.replace(/\s/g, ''))
    }
})

test('layout refuses link text of more lines than it can place', async () => {
  const [problem] = (await layout(withText('a --> b', 'a\nb\nc\nd\ne\nf'), 1088)).diagnostics
  assert.equal(problem.message, 'Invalid edge for layout.')
})

test('a long text leaves no blank band above or below the drawing', async () => {
  for (const direction of ['LR', 'BT']) {
    const view = { ...withText('a --> b', long), direction }
    const { boxes, routes, height } = unwrap(await layout(view, 1088))
    const { y, lines } = routes[0].label
    assert.equal(Math.min(y - 12, ...boxes.map((b) => b.y)), 12, direction)
    assert.equal(Math.max(y + 4 + 15 * (lines.length - 1), ...boxes.map((b) => b.y + b.h)), height - 12, direction)
  }
})

test('text of several lines beside links that meet stays between the two rows', async () => {
  const lines = 'one<br/>two<br/>three<br/>four<br/>five'
  const view = graph(`a -->|${lines}| d\nb -->|x| d\nc -->|${lines}| d`)
  const g = unwrap(await layout(view, 1088))
  const above = Math.max(...['a', 'b', 'c'].map((id) => boxOf(g, id).y + boxOf(g, id).h))
  for (const { label, key } of g.routes) {
    assert.ok(label.y - 12 >= above, key + ' starts beside the row above')
    assert.ok(label.y + 4 + 15 * ((label.lines?.length ?? 1) - 1) <= boxOf(g, 'd').y, key + ' ends beside the row below')
  }
})

test('two texts of several lines beside a group have room at every width', async () => {
  const text = 'one<br/>two<br/>three'
  const view = graph(`subgraph g[Desk]\na\nb\nend\nd -->|${text}| a\nd -->|${text}| b\na --> b\na --> d`)
  for (const width of [1088, 720, 328]) clear(view, unwrap(await layout(view, width)))
})

test('links keep off the folded corner of a note', async () => {
  for (const direction of ['LR', 'RL', 'TB', 'BT'])
    for (const width of [1088, 328]) {
      const view = { ...graph('n@{ shape: note, label: "n" } --> a\nn --> b\nn --> c'), direction }
      const g = unwrap(await layout(view, width))
      const { x, y, w } = boxOf(g, 'n')
      for (const { points: [start], key } of g.routes)
        assert.ok(start.y - y >= 12 || x + w - start.x >= 12, `${key} at ${width} px, ${direction}`)
    }
})

test('the text of a loop stays between the other links of its part', async () => {
  const view = withText('subgraph g[Desk]\na --> b\nend\nc --> a\na --> c\na --> a', long)
  for (const width of [1088, 720]) {
    const g = unwrap(await layout(view, width))
    clear(view, g)
    assert.ok(g.routes.at(-1).label.lines.length > 1)
  }
})

test('a stack is 10 px wider and taller than a part with the same content, which sits on its front sheet', async () => {
  const view = structuredClone(graph('a["Order desk"] --> s@{ shape: docs, label: "Order desk" }'))
  view.nodes.forEach((node) => Object.assign(node, { kind: 'worker', subtitle: 'Night shift', inside: { type: 'flowchart', count: 3 } }))
  const { boxes: [part, stack] } = unwrap(await layout({ ...view, direction: 'TB' }, 1088))
  assert.deepEqual([stack.w - part.w, stack.h - part.h, stack.titleY - part.titleY], [10, 10, 10])
  assert.deepEqual(stack.lines, part.lines)
})

test('in a column of one width, a stack wraps its name to its narrower front sheet', async () => {
  const name = 'i'.repeat(80)
  const g = unwrap(await layout(graph(`a["${name}"] --> s@{ shape: docs, label: "${name}" }\ns --> a`), 328))
  const [part, stack] = g.boxes
  assert.equal(stack.w, part.w)
  assert.ok(stack.lines[0].length < part.lines[0].length)
})

/** Checks that no link meets a stack in the top left or bottom right of its box, where no sheet is drawn. */
function offTheCorners(view, g) {
  for (const [i, { points, key }] of g.routes.entries())
    for (const [id, { x, y }] of [[view.edges[i].from, points[0]], [view.edges[i].to, points.at(-1)]]) {
      if (view.nodes.find((node) => node.id === id).shape !== 'stacked') continue
      const box = boxOf(g, id)
      const [left, top, right, bottom] = [x - box.x, y - box.y, box.x + box.w - x, box.y + box.h - y]
      assert.ok((left >= 10 || top >= 10) && (right >= 10 || bottom >= 10), key + ' ends in an empty corner')
    }
}

test('a crowded stack keeps every link off its empty corners', async () => {
  for (const direction of ['LR', 'RL', 'TB', 'BT'])
    for (const [before, ids] of [
      ['', 'bcdefghijklmno'],
      ['subgraph desk[Group]\nz --> s\nend\n', 'bcdefghijklmno'],
      ['subgraph desk[Group]\ns\nend\n', 'bcdefg'],
    ]) {
      const links = [...ids].map((id) => 's --> ' + id)
      const view = { ...graph(before + 's@{ shape: docs, label: "s" }\n' + links.join('\n')), direction }
      const g = unwrap(await layout(view, 1088))
      clear(view, g)
      offTheCorners(view, g)
    }
})

test('a stack in a group grows with its links, so the drawing still reads across', async () => {
  const links = [...'bcdefg'].map((id) => 's --> ' + id).join('\n')
  const g = unwrap(await layout(graph('subgraph desk[Group]\ns@{ shape: docs, label: "s" }\nend\n' + links), 1088))
  const s = boxOf(g, 's')
  for (const { points: [start], key } of g.routes) assert.equal(start.x, s.x + s.w, key)
})

test('a link moved aside for its text still ends on a sheet', async () => {
  const view = structuredClone(graph(
    'subgraph g[Desk]\na@{ shape: docs, label: "Pay" } --> b@{ shape: docs, label: "Orders" }\nend\na --> c@{ shape: docs, label: "Pay" }\nb --> c\nb --> a',
  ))
  view.edges[1].label = long
  view.edges[2].label = long.slice(0, 50).trim()
  const g = unwrap(await layout(view, 328))
  offTheCorners(view, g)
})

test('a note stands alone or in a group, with its text in the middle', async () => {
  const alone = unwrap(await layout(graph('n@{ shape: note, label: "Ask first" }'), 328))
  assert.deepEqual([alone.boxes[0].h, alone.boxes[0].titleY], [34, 21])
  const view = structuredClone(graph('subgraph g[Desk]\nn@{ shape: note, label: "Ask first" }\na["One<br/>two<br/>three"]\nend\nn --> b\na --> b'))
  for (const width of [1088, 328]) {
    const g = unwrap(await layout(view, width))
    clear(view, g)
    const { titleY, h } = boxOf(g, 'n')
    assert.equal(titleY, h / 2 + 4)
  }
})

for (const [name, body, code, text] of [
  ['a name of only breaks', 'a["<br/><br/>"] --> b', 'E_UNSUPPORTED', '<br/><br/>'],
  ['a shape with no name', 'a@{ shape: }', 'E_UNSUPPORTED', 'shape'],
  ['two outlines on one part', 'a[(Orders)]@{ shape: docs }', 'E_UNSUPPORTED', '@{ shape: docs }'],
])
  test(name + ' is refused where it is', () => {
    const source = 'flowchart LR\n' + body
    const [problem] = parse(source).diagnostics
    assert.deepEqual([problem.code, source.slice(problem.range.start, problem.range.end)], [code, text])
  })

test('settings can take several lines, and a name keeps its breaks, entities and Markdown', () => {
  const label = (written) => graph(`a@{ ${written} }`).nodes[0].label
  assert.equal(label('\n  shape: docs\n  label: "Order<br/>desk"\n'), 'Order\ndesk')
  assert.equal(label('shape: docs, label: "Order\n  desk"'), 'Order\ndesk')
  assert.equal(label(`label: 'Orders &amp; "refunds"'`), 'Orders & "refunds"')
  assert.equal(label('label: "`**Order<br/>desk**`"'), 'Order\ndesk')
})

test('a queue squeezed into a wide drawing keeps the words of its name whole', async () => {
  const chain = ['a[Website] --> b[Front door]', 'b --> c[Orders]', 'c --> q@{ shape: das, label: "Event<br/>stream" }',
    'q --> d[Background]', 'd --> e[Reporting]']
  const view = graph(chain.join('\n'))
  for (let width = 700; width <= 1088; width += 4) {
    const { lines } = unwrap(await layout(view, width)).boxes.find((box) => box.id === 'q')
    assert.deepEqual(lines, ['Event', 'stream'], `at ${width} px`)
  }
})
