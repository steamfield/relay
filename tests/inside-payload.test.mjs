/** What a published view can open, and where a link to a group ends. */
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { test } from 'node:test'
import { build } from 'esbuild'
import { chromium } from 'playwright-core'
import { decodeIndex, decodeScene, encodeIndex, encodeScene, validateScene } from '@steamfield/relay/payload'
import { renderFigure } from '@steamfield/relay/render'
import { value } from './fixtures.mjs'
import { scene } from './nested-fixtures.mjs'
import { scene as sequence } from './sequence-fixtures.mjs'

function refused(result) {
  assert.equal(result.ok, false)
  assert.deepEqual(result.diagnostics.map((d) => d.code), ['E_PAYLOAD'])
  assert.equal(result.diagnostics[0].cause, undefined)
}

function rejectsIndex(original, cases) {
  for (const [name, change] of cases) {
    test('the index refuses ' + name, () => {
      value(encodeIndex(original))
      const input = structuredClone(original)
      change(...input.views)
      refused(decodeIndex(JSON.stringify(input)))
      refused(encodeIndex(input))
    })
  }
}

function roundTrip(input) {
  assert.deepEqual(value(validateScene(input)), input)
  assert.deepEqual(value(decodeScene(value(encodeScene(input)))), input)
}

const part = (id, inside = null, outside = false) => ({ id, inside, outside })
const group = (id, nodes, inside = null) => ({ id, nodes, inside })
const link = (from, to) => ({ id: from + '>' + to, from, to })
const chart = (nodes, groups = [], edges = []) => ({
  figureId: 'store-v0', path: 'store', title: 'Store', nodes, groups, edges,
})
const index = (...views) => ({ version: 1, scope: 'store', views })
const two = { type: 'sequence', count: 2 }
const conversation = {
  figureId: 'store-v1', path: 'store.shop', title: 'Shop', type: 'sequence',
  nodes: [part('checkout'), part('payments'), part('bank')],
  groups: [],
  edges: [link('checkout', 'payments'), link('payments', 'bank')],
}
const shop = index(chart([part('shop', two)]), conversation)

test('a flowchart inside a part keeps its exact version 1 bytes and reads back as a count of parts', () => {
  const input = index(chart([part('shop', { type: 'flowchart', count: 1 })]), {
    figureId: 'store-v1', path: 'store.shop', title: 'Shop', nodes: [part('api')], groups: [], edges: [],
  })
  const wire = '{"version":1,"scope":"store","views":[' +
    '{"figureId":"store-v0","path":"store","title":"Store",' +
    '"nodes":[{"id":"shop","inside":1,"outside":false}],"groups":[],"edges":[]},' +
    '{"figureId":"store-v1","path":"store.shop","title":"Shop",' +
    '"nodes":[{"id":"api","inside":0,"outside":false}],"groups":[],"edges":[]}]}'
  assert.equal(value(encodeIndex(input)), wire)
  assert.deepEqual(value(decodeIndex(wire)), input)
})

test('three participants exchanging two messages publish a typed count of two', () => {
  const wire = value(encodeIndex(shop))
  assert.deepEqual(JSON.parse(wire).views[0].nodes[0].inside, { type: 'sequence', count: 2 })
  assert.deepEqual(value(decodeIndex(wire)), shop)
})

rejectsIndex(shop, [
  ['a count of participants in place of messages', (root) => (root.nodes[0].inside.count = 3)],
  ['a flowchart count for a sequence of the same size', (root) => (root.nodes[0].inside = 2)],
  ['a sequence with no messages even when the count agrees', (root, child) => {
    root.nodes[0].inside.count = 0
    child.edges = []
  }],
  ['a box inside a sequence box', (_, child) => {
    child.groups = [group('front', ['checkout']), { ...group('back', ['bank']), parent: 'front' }]
  }],
])

const self = index(chart([part('payments', two)]), {
  ...conversation, path: 'store.payments', title: 'Payments',
  nodes: [part('checkout'), { ...part('payments'), self: true }, part('bank')],
})

test('the index keeps the identity of the opened part in its own sequence', () => {
  assert.deepEqual(value(decodeIndex(value(encodeIndex(self)))), self)
})

const payments = structuredClone(sequence)
payments.path = 'store.payments'
payments.nodes[1].self = true

test('the sequence scene retains self on the opened participant', () => roundTrip(payments))

rejectsIndex(self, [
  ['self on a participant unrelated to the opened part', (_, child) => (child.nodes[2].self = true)],
  ['self in a flowchart even on the opened ID', (root, child) => {
    delete child.type
    root.nodes[0].inside = 3
  }],
  ['self at the root of a run', (root) => {
    root.type = 'sequence'
    root.nodes.push({ ...part('counter'), self: true })
    root.edges.push(link('counter', 'payments'))
  }],
])

test('an index cannot open another view from self even when that view exists', () => {
  value(encodeIndex(self))
  const input = structuredClone(self)
  input.views[1].nodes[1].inside = { type: 'flowchart', count: 1 }
  input.views.push({
    figureId: 'store-v2', path: 'store.payments.payments', title: 'Ledger',
    nodes: [part('ledger')], groups: [], edges: [],
  })
  refused(encodeIndex(input))
  refused(decodeIndex(JSON.stringify(input)))
})

for (const [name, fields] of [
  ['opens another view', { inside: two }],
  ['is also outside', { outside: true }],
]) {
  test('a scene refuses a self participant that ' + name, () => {
    const input = structuredClone(payments)
    value(validateScene(input))
    Object.assign(input.nodes[1], fields)
    refused(validateScene(input))
    refused(decodeScene(JSON.stringify(input)))
  })
}

test('a sequence can consist entirely of neighbors exchanging one message', () => {
  const root = chart(
    [part('shop', { type: 'sequence', count: 1 }), part('buyer'), part('bank')], [],
    [link('buyer', 'shop'), link('shop', 'bank')],
  )
  const input = index(root, {
    ...conversation, nodes: [part('buyer', null, true), part('bank', null, true)],
    edges: [link('buyer', 'bank')],
  })
  assert.deepEqual(value(decodeIndex(value(encodeIndex(input)))), input)
})

const backend = chart(
  [part('shop'), part('api'), part('orders'), part('cache')],
  [group('backend', ['api']), { ...group('data', ['orders', 'cache']), parent: 'backend' }],
  [link('shop', 'backend'), link('api', 'data'), link('orders', 'cache')],
)

test('a member of a nested group can stand for itself when the outer group opens a sequence', () => {
  const root = structuredClone(backend)
  root.groups[0].inside = { type: 'sequence', count: 1 }
  const input = index(root, {
    ...conversation, path: 'store.backend', title: 'Backend',
    nodes: [part('shop', null, true), { ...part('orders'), self: true }],
    edges: [link('shop', 'orders')],
  })
  assert.deepEqual(value(decodeIndex(value(encodeIndex(input)))), input)
})

const data = structuredClone(backend)
data.groups[1].inside = { type: 'flowchart', count: 1 }
const opened = index(data, {
  figureId: 'store-v1', path: 'store.data', title: 'Data',
  nodes: [part('api', null, true), part('shop', null, true), part('db')],
  groups: [], edges: [link('api', 'db'), link('db', 'shop')],
})

test('links to the opened group and its parent both identify outside parts', () => {
  const wire = value(encodeIndex(opened))
  assert.equal(JSON.parse(wire).views[0].groups[1].inside, 1)
  assert.deepEqual(value(decodeIndex(wire)), opened)
})

rejectsIndex(opened, [
  ['a direct group neighbor counted as local', (root, child) => {
    child.nodes[0].outside = false
    root.groups[1].inside.count = 2
  }],
  ['a neighbor of the enclosing group counted as local', (root, child) => {
    child.nodes[1].outside = false
    root.groups[1].inside.count = 2
  }],
])

test('a link from inside the parent to that parent makes no neighbor for the child', () => {
  const input = structuredClone(opened)
  const [root, child] = input.views
  root.edges[1] = link('api', 'backend')
  child.nodes[0].outside = false
  root.groups[1].inside.count = 2
  assert.deepEqual(value(decodeIndex(value(encodeIndex(input)))), input)
})

const deep = structuredClone(backend)
deep.groups[0].parent = 'system'
deep.groups.push({ ...group('system', []), parent: 'world' }, group('world', []))

test('four levels can include groups whose only members are other groups', () => {
  const input = index(deep)
  assert.deepEqual(value(decodeIndex(value(encodeIndex(input)))), input)
})

rejectsIndex(index(deep), [
  ['a fifth group level', (root) => {
    root.groups[3].parent = 'universe'
    root.groups.push(group('universe', []))
  }],
  ['a group with no parts or child groups', (root) => root.groups.push(group('empty', []))],
])

rejectsIndex(index(backend), [
  ['an unknown parent', (root) => (root.groups[1].parent = 'missing')],
  ['a cycle between two groups', (root) => (root.groups[0].parent = 'data')],
  ['one part in two groups', (root) => root.groups[0].nodes.push('orders')],
  ['a link from a group to itself', (root) => root.edges.push(link('data', 'data'))],
])

function still() {
  const input = structuredClone({ ...scene, story: null, focus: [], transcript: [] })
  for (const layout of Object.values(input.layouts)) delete layout.routes[0].messages
  return input
}

test('links end on the outlines of outer and inner groups in both layouts', () => roundTrip(still()))

test('a scene writes a number for a flowchart and a message count for a sequence', () => {
  const input = still()
  input.nodes[0].inside = two
  input.groups[1].inside = { type: 'flowchart', count: 1 }
  const wire = value(encodeScene(input))
  const { nodes, groups } = JSON.parse(wire)
  assert.deepEqual([nodes[0].inside, groups[1].inside], [{ type: 'sequence', count: 2 }, 1])
  assert.deepEqual(value(decodeScene(wire)), input)
})

test('a part can link to its own group from the inside of the outline', () => {
  const input = still()
  input.edges[2] = { ...input.edges[2], ...link('api', 'backend') }
  const { wide, compact } = input.layouts
  Object.assign(wide.routes[2], {
    key: 'api>backend', points: [{ x: 284, y: 122 }, { x: 260, y: 122 }], distances: [0, 24],
  })
  Object.assign(compact.routes[2], {
    key: 'api>backend', points: [{ x: 164, y: 140 }, { x: 164, y: 100 }], distances: [0, 40],
  })
  roundTrip(input)
})

test('a route to a group cannot stop at its first part instead', () => {
  const input = still()
  value(validateScene(input))
  const route = input.layouts.compact.routes[0]
  route.points[1].y = 140
  route.distances[1] = 80
  refused(validateScene(input))
})

test('a group with only internal links retains its own direction and refuses an unknown one', () => {
  const input = still()
  input.edges.pop()
  for (const layout of Object.values(input.layouts)) layout.routes.pop()
  input.groups[1].direction = 'TB'
  roundTrip(input)
  input.groups[1].direction = 'XX'
  refused(validateScene(input))
})

test('a labeled send to a group keeps its transcript and all descendants in focus', () => roundTrip(scene))

test('a focused link to a group needs even the parts of its inner groups', () => {
  const input = structuredClone(scene)
  input.focus[0].routes = ['shop>backend']
  input.focus[0].nodes = ['shop', 'api', 'orders']
  const result = validateScene(input)
  refused(result)
  assert.match(result.diagnostics[0].location, /^\$\.focus/)
})

test('a send between groups names both ends in the transcript and the phone label', () => {
  const input = structuredClone(scene)
  input.nodes[0].group = 'front'
  input.groups.push({ id: 'front', label: 'Storefront', nodes: ['shop'], inside: null })
  input.edges[0] = { ...input.edges[0], ...link('front', 'backend') }
  input.focus[0].routes = ['front>backend']
  Object.assign(input.story.steps[0].timed[0].transfers[0], { from: 'front', key: 'front>backend' })
  input.transcript[0].events = ['Storefront → Backend · Order · Delivered']
  const { wide, compact } = input.layouts
  wide.groups.push({ id: 'front', x: 8, y: 52, w: 208, h: 120, headingX: 20, headingY: 73, headingWidth: 72 })
  compact.groups.push({ ...wide.groups[2], x: 6, y: 2, w: 316, h: 90, headingX: 18, headingY: 23 })
  compact.boxes[0].y = 34
  for (const layout of [wide, compact]) layout.routes[0].key = 'front>backend'
  wide.routes[0].points[0].x = 216
  wide.routes[0].distances[1] = 44
  compact.routes[0].points[0].y = 92
  compact.routes[0].distances[1] = 8
  compact.routes[0].messages = [
    { step: 'order', x: 0, y: 0, width: 0, lines: ['Storefront → Backend', 'Order'] },
  ]
  roundTrip(input)
})

test('the explorer opens the part marked 2 messages and Back returns focus to it', async (t) => {
  const root = { ...still(), path: 'store', title: 'Store', groups: [], edges: [] }
  root.nodes = [{ ...root.nodes[0], inside: two }]
  for (const layout of Object.values(root.layouts)) {
    layout.boxes = [{ ...layout.boxes[0], h: 76 }]
    layout.groups = []
    layout.routes = []
    layout.height = layout.boxes[0].y + 88
  }
  const child = structuredClone({ ...sequence, path: 'store.shop', title: 'Shop' })
  child.edges.length = child.sequence.items.length = 2
  for (const layout of Object.values(child.layouts)) layout.routes.length = 2
  const html = [root, child].map((s, i) => value(renderFigure(s, { instanceId: 'store-v' + i }))).join('')
  const css = ['figure', 'interactive']
    .map((id) => readFileSync(new URL(import.meta.resolve('@steamfield/relay/' + id + '.css')), 'utf8'))
    .join('\n')
  const bundle = await build({
    entryPoints: ['@steamfield/relay/explorer'], bundle: true, write: false, format: 'iife', globalName: 'relay',
  })
  const browser = await chromium.launch()
  t.after(() => browser.close())
  const page = await browser.newPage({ reducedMotion: 'reduce' })
  await page.setContent(
    '<style>' + css + '</style><section data-relay-root="store">' + html +
    '<script type="application/json" data-relay-index>' + value(encodeIndex(shop)) + '</script></section>',
  )
  await page.addScriptTag({ content: bundle.outputFiles[0].text })
  await page.evaluate(() => {
    const result = relay.mountExplorer(document.querySelector('section'))
    if (!result.ok) throw new Error(JSON.stringify(result.diagnostics))
    window.explorer = result.value
  })
  const button = page.getByRole('button', { name: 'Explore Shop' })
  assert.ok(await page.getByText('2 messages', { exact: true }).filter({ visible: true }).isVisible())
  await button.click()
  assert.equal(await page.evaluate(() => explorer.current()), 'store.shop')
  assert.ok(await page.getByText('Charge $42', { exact: true }).filter({ visible: true }).isVisible())
  await page.getByRole('button', { name: 'Back to Store' }).click()
  assert.equal(await page.evaluate(() => explorer.current()), 'store')
  assert.ok(await button.evaluate((el) => el === document.activeElement))
})
