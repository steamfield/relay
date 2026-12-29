/** A drawing that lost its direction or outgrew its column says so, with what to change. */
import test from 'node:test'
import assert from 'node:assert/strict'
import { fitOf, savingsIn } from '../dist/layout/fit.js'
import { fitWarning } from '../dist/publish/fit.js'
import { prepareDocument } from '../dist/publish/index.js'
import { renderMarkdown } from '../dist/reader/index.js'
import { document, value } from './fixtures.mjs'

const fence = (...lines) => ['```mermaid', ...lines, '```', ''].join('\n')
const names = ['Front door', 'Order service', 'Payment client', 'Retry policy', 'Card network']
const chain = (direction, labels = names) =>
  'flowchart ' + direction + '\n' + labels.map((label, i) => `p${i}[${label}]`).join(' --> ')
const orders = (direction = 'LR', labels) => fence(chain(direction, labels), '%%@relay 1', '%%@view orders "Orders"')

async function publish(markdown, options) {
  const { roots, report } = value(await prepareDocument(markdown, options))
  return { views: roots.flatMap((root) => root.views), report }
}

/** Whether each link of the wide drawing leads to a part further right. */
const readsAcross = ({ scene }) => {
  const x = new Map(scene.layouts.wide.boxes.map((box) => [box.id, box.x]))
  return scene.edges.every(({ from, to }) => x.get(from) < x.get(to))
}

test('a drawing that turned says what width it needed, and has its direction back at that width', async () => {
  const { views, report } = await publish(orders(), { width: 700, strict: true })
  assert.equal(readsAcross(views[0]), false)
  assert.equal(views[0].fit.kind, 'turned')
  const { needs } = views[0].fit
  assert.ok(needs > 700)
  assert.equal(report.valid, true)
  const [{ code, severity, message, range, path, stage }, ...others] = report.diagnostics
  assert.deepEqual(others, [])
  assert.deepEqual({ code, severity, path, stage, line: range.line }, {
    code: 'W_FOLD',
    severity: 'warning',
    path: 'orders',
    stage: 'layout',
    line: 5,
  })
  assert.equal(
    message,
    `Orders is written left to right but drawn top to bottom. It needs ${needs} px and its column has 700.`,
  )

  const wider = await publish(orders(), { width: needs })
  assert.equal(readsAcross(wider.views[0]), true)
  assert.deepEqual(wider.report.diagnostics, [])
})

test('shortening the part it names by what it asks for is enough', async () => {
  const { views } = await publish(orders(), { width: 700 })
  const [{ id, saves }] = views[0].fit.savings
  const width = views[0].fit.needs - 8
  const before = await publish(orders(), { width })
  assert.equal(before.views[0].fit.kind, 'turned')
  assert.match(before.report.diagnostics[0].repair, new RegExp(`^To save 8 px, .*: ${names[Number(id.slice(1))]} \\(up to`))
  assert.ok(saves >= 8)
  const shorter = names.map((name, i) => ('p' + i === id ? name.slice(0, -2) : name))
  assert.equal((await publish(orders('LR', shorter), { width })).views[0].fit.kind, 'fits')
})

test('a drawing in its own direction gets no warning, whatever its phone drawing does', async () => {
  for (const [markdown, width] of [
    [orders('LR', names.slice(0, 3)), 700],
    [orders('TB'), 480],
    [orders('RL', names.slice(0, 3)), 700],
  ]) {
    const { views, report } = await publish(markdown, { width })
    assert.deepEqual(views[0].fit, { kind: 'fits' })
    assert.deepEqual(report.diagnostics, [])
  }
})

test('right to left is asked for in its own words', async () => {
  const { report } = await publish(orders('RL'), { width: 700 })
  assert.match(report.diagnostics[0].message, /^Orders is written right to left but drawn top to bottom\./)
})

test('a graph too large to read across is told to split, not to shorten its names', async () => {
  const parts = Array.from({ length: 18 }, (_, i) => 'Part ' + i)
  const { views, report } = await publish(orders('LR', parts), {})
  assert.deepEqual(views[0].fit, { kind: 'crowded' })
  assert.match(report.diagnostics[0].message, /It has 18 parts/)
  assert.match(report.diagnostics[0].repair, /diagrams of their own/)
})

test('a drawing wider than its column says that readers will scroll', async () => {
  const { views, report } = await publish(document('Examples/platform'), { width: 640, strict: true })
  assert.equal(views[0].fit.kind, 'wide')
  assert.ok(views[0].fit.width > 640)
  assert.deepEqual(
    report.diagnostics.map(({ code, path }) => [code, path]),
    [['W_WIDE', 'shop']],
  )
})

test('a chart that is too wide is told about its names, because it has no parts to move', async () => {
  const months = Array.from({ length: 40 }, (_, i) => `"Month ${i + 1}"`)
  const chart = ['xychart', `x-axis [${months.join(', ')}]`, `bar [${months.map((_, i) => i + 1).join(', ')}]`]
  const { report } = await publish(fence(...chart, '%%@relay 1', '%%@view calls'), { width: 480 })
  assert.deepEqual(report.diagnostics.map(({ code, repair }) => [code, repair]),
    [['W_WIDE', 'Shorten its names, or split it into two diagrams.']])
})

test('the width it names works for real drawings, whose gaps grow with the column', async () => {
  const shop = document('apps/landing/src/diagrams/shop')
  const { views } = await publish(shop, { width: 720 })
  for (const path of ['shop.catalog', 'shop.background']) {
    const { needs } = views.find(({ scene }) => scene.path === path).fit
    const wider = await publish(shop, { width: needs })
    assert.equal(wider.views.find(({ scene }) => scene.path === path).fit.kind, 'fits', `${path} at ${needs}`)
  }
})

test('a column as narrow as a phone names a width that works too', async () => {
  const [{ fit }] = (await publish(orders(), { width: 490 })).views
  assert.equal(fit.kind, 'turned')
  assert.equal((await publish(orders(), { width: fit.needs })).views[0].fit.kind, 'fits')
})

test('a drawing too long for any column says at least how much it needs', async () => {
  const { views, report } = await publish(orders('LR', [...names, ...names]), { width: 700 })
  assert.equal(views[0].fit.atLeast, true)
  assert.match(report.diagnostics[0].message, /It needs at least 1[1-9]\d\d px and its column has 700\.$/)
})

test('a name is only blamed for width that shortening it would give back', async () => {
  const marked = (graph, ...metadata) => fence(graph, '%%@relay 1', '%%@view orders "Orders"', ...metadata)
  const jobs = chain('LR', names.with(2, 'Jobs'))
  const grouped = `flowchart LR
    subgraph team[Everything the order team runs]
      p2[Jobs]
    end
    p0[Front door] --> p1[Order service] --> p2 --> p3[Retry policy] --> p4[Card network]`
  const cases = {
    'a group heading': marked(grouped),
    'status rows': marked(jobs, '%%@rows p2 p1 p3'),
    'an ownership line': marked(jobs, '%%@step take "Taken"', '%%@owner p2 p1'),
  }
  for (const [reason, markdown] of Object.entries(cases)) {
    const { views } = await publish(markdown, { width: 600 })
    assert.equal(views[0].fit.kind, 'turned', reason)
    assert.ok(!views[0].fit.savings.some(({ id }) => id === 'p2'), reason)
  }
})

test('long link labels are named when they are what takes the room', async () => {
  const labels = ['checks the card details', 'asks the bank to approve', 'waits for the confirmation']
  const graph = 'flowchart LR\n' + labels.map((label, i) => `n${i}[Part ${i}] -->|${label}| n${i + 1}`).join('\n')
  const { views, report } = await publish(fence(graph, '%%@relay 1', '%%@view orders "Orders"'), { width: 700 })
  const { needs, labels: saves } = views[0].fit
  assert.ok(saves > needs - 700)
  assert.match(report.diagnostics[0].repair, new RegExp(`^It has to lose ${needs - 700} px\\. Shorten its link labels \\(up to ${saves} px\\)\\.`))
})

test('a graph without link labels is never told to shorten them', async () => {
  const labels = Array.from({ length: 4 }, (_, i) => 'Service number ' + i)
  const graph = chain('LR', labels).replace('\n', '\nsubgraph cloud[Our cloud]\nsubgraph shop[Shop]\n') + '\nend\nend'
  const { views, report } = await publish(fence(graph, '%%@relay 1', '%%@view orders "Orders"'), { width: 900 })
  assert.deepEqual([views[0].fit.kind, views[0].fit.labels], ['turned', 0])
  assert.doesNotMatch(report.diagnostics[0].repair, /link labels/)
})

test('a drawing with no other way to go is reported without a width', async () => {
  const drawn = { geometry: { width: 300 }, across: false, dense: false }
  assert.deepEqual(await fitOf('LR', 700, drawn, async () => undefined), { kind: 'turned', savings: [], labels: 0 })
})

test('a state diagram is told how to turn in its own syntax', () => {
  const view = { title: 'Order', direction: 'LR', type: 'state', nodes: [], actions: [{ name: 'relay' }], range: {} }
  assert.match(fitWarning(view, { kind: 'turned', savings: [], labels: 0 }, 700).repair, /write it as direction TB\.$/)
})

test('text that sets no column by itself, or only wraps, is not suggested first', () => {
  const part = (id, x, w, natural) => ({ id, x, w, natural, least: 84 })
  const parts = [
    part('even', 0, 150, 150),
    part('peer', 0, 150, 149.5),
    part('wrapped', 200, 164, 240),
    part('long', 420, 140, 140),
    part('small', 600, 100, 100),
  ]
  assert.deepEqual(savingsIn({ width: 700, parts, gap: 56, unlabeledGap: 56 }), {
    savings: [
      { id: 'long', saves: 24 },
      { id: 'wrapped', saves: 48 },
    ],
    labels: 0,
  })
})

test('an author who never opted in to Relay gets no advice about shape', async () => {
  const plain = fence(chain('LR'))
  const { views, report } = await publish(plain, { width: 700, plain: true })
  assert.equal(views[0].fit.kind, 'turned')
  assert.deepEqual(report.diagnostics, [])
})

test('a reader never sees the advice, even where a diagram is missing', async () => {
  const inside = (path, graph) => fence(graph, '%%@relay 1', '%%@view ' + path)
  const healthy = orders() + inside('orders.p0', chain('LR', names.map((name) => name + ' in')).replaceAll(/\bp(\d)/g, 'q$1'))
  const article = value(await renderMarkdown(healthy, { width: 700 }))
  assert.deepEqual(
    article.diagnostics.map(({ code, path }) => [code, path]),
    [
      ['W_FOLD', 'orders'],
      ['W_FOLD', 'orders.p0'],
    ],
  )
  assert.doesNotMatch(article.html, /relay-notice|top to bottom/)

  // Labels with no room between them fail the outer drawing, which takes the turned one inside with it.
  const crowd = Array.from({ length: 9 }, (_, i) =>
    Array.from({ length: i }, (_, j) => `p${j} -->|${'W'.repeat(40)}| p${i}`),
  ).flat()
  const impossible = fence('flowchart LR', ...crowd, '%%@relay 1', '%%@view orders "Orders"')
  const broken = value(await renderMarkdown(impossible + healthy.slice(orders().length), { width: 700 }))
  assert.deepEqual(broken.roots, [])
  assert.deepEqual(
    broken.diagnostics.map(({ code }) => code),
    ['E_LAYOUT'],
  )
})

test('tables that couldn’t go sideways aren’t called stacked, and the repair is written for an ER diagram', async () => {
  const chainOfTables = ['Customer ||--o{ Order : places', 'Order ||--|{ Line : contains', 'Line }o..|| Product : needs']
  const inGroups = ['subgraph Orders', 'subgraph Sales', 'Order', 'end', 'end', 'Orders ||--o{ Sales : contains']
  const warningOf = async (lines, width) => {
    const markdown = fence('erDiagram', 'direction LR', ...lines, '%%@relay 1', '%%@view orders "Orders"')
    return (await publish(markdown, { width })).report.diagnostics[0]
  }
  const needsWidth = await warningOf(chainOfTables, 700)
  assert.match(needsWidth.message, /^Orders is written left to right but couldn’t be drawn that way\. It needs (at least )?\d+ px/)
  const { message, repair } = await warningOf(inGroups, 1088)
  assert.match(message, /^Orders is written left to right but couldn’t be drawn that way\./)
  assert.match(repair, /write it as direction TB\.$/)
})

test('a class as wide as its field needs isn’t told to shorten its name', async () => {
  const markdown = fence('classDiagram', 'direction LR', 'class Buyer {', 'String extraordinarilyLongAccountName', '}',
    'Buyer --> Order', '%%@relay 1')
  const [{ code, repair }] = (await publish(markdown, { width: 575 })).report.diagnostics
  assert.equal(code, 'W_FOLD')
  assert.doesNotMatch(repair, /Buyer/)
})

test('a large drawing that shorter text can’t save is told to move parts out', async () => {
  const names = Array.from({ length: 9 }, (_, i) => `p${i}[Step ${i}]`)
  const source = ['```mermaid', 'flowchart LR', names.join(' --> '), '%%@relay 1', '```', ''].join('\n')
  const { report } = value(await prepareDocument(source, { width: 640 }))
  assert.match(report.diagnostics[0].repair, /Move some of its parts into a diagram of their own, or write it as flowchart TB\.$/)
})
