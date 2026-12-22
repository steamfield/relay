/** A drawing that lost its direction or outgrew its column says so, with what to change. */
import test from 'node:test'
import assert from 'node:assert/strict'
import { fitOf } from '../dist/layout/fit.js'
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

test('a drawing with no other way to go is reported without a width', () => {
  assert.deepEqual(fitOf({ direction: 'LR', across: false, dense: false, width: 700, drawn: 300 }), {
    kind: 'turned',
    savings: [],
  })
})

test('text that sets no column by itself, or only wraps, is not suggested first', () => {
  const part = (id, x, w, natural) => ({ id, x, w, natural })
  const parts = [
    part('even', 0, 150, 150),
    part('peer', 0, 150, 149.5),
    part('wrapped', 200, 164, 240),
    part('long', 420, 140, 140),
    part('small', 600, 100, 100),
  ]
  const fit = fitOf({ direction: 'LR', across: false, dense: false, width: 600, drawn: 300, sideways: { width: 700, parts } })
  assert.deepEqual(fit, {
    kind: 'turned',
    needs: 700,
    savings: [
      { id: 'long', saves: 24 },
      { id: 'wrapped', saves: 48 },
    ],
  })
})

test('an author who never opted in to Relay gets no advice about shape', async () => {
  const plain = fence(chain('LR'))
  const { views, report } = await publish(plain, { width: 700, plainFlowcharts: true })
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
