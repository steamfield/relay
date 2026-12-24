/** State names, subtitles and descriptions have to survive publication for readers of both drawings. */
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { decodeIndex, decodeScene, encodeIndex, encodeScene, validateScene } from '@steamfield/relay/payload'
import { value } from './fixtures.mjs'
import { scene } from './state-fixtures.mjs'

test('a state diagram keeps its accessible title and description', () => {
  const accessible = { title: 'Orders', description: 'An order can ship or be refunded.' }
  const described = { ...scene, accessible }
  assert.deepEqual(value(decodeScene(value(encodeScene(described)))), described)
})

test('both drawings keep the line breaks an author put in a state subtitle', () => {
  const order = structuredClone(scene)
  order.nodes[0].subtitle = 'Payment\npending'
  for (const layout of Object.values(order.layouts)) layout.boxes[0].subtitle = ['Payment', 'pending']
  value(validateScene(order))
  order.layouts.compact.boxes[0].subtitle = ['Payment pending']
  const { diagnostics } = validateScene(order)
  assert.deepEqual(diagnostics.map((d) => [d.code, d.location]), [
    ['E_PAYLOAD', '$.layouts.compact.boxes[0].subtitle'],
  ])
})

test('a choice cannot announce itself as an end', () => {
  const order = structuredClone(scene)
  order.nodes[3].label = 'End'
  const { diagnostics } = validateScene(order)
  assert.deepEqual(diagnostics.map((d) => [d.code, d.location]), [['E_PAYLOAD', '$.nodes[3].label']])
})

for (const [name, place, change] of [
  ['a state in the shape of a cylinder', '$.nodes[0].shape', (s) => (s.nodes[0].shape = 'cylinder')],
  ['a choice from another view', '$.nodes[3]', (s) => (s.nodes[3].outside = true)],
  ['a state that is the part its view opens', '$.nodes[0].self', (s) => {
    s.path = 'shop.orders'
    s.nodes[0].self = true
  }],
])
  test('a scene refuses ' + name, () => {
    const order = structuredClone(scene)
    change(order)
    const { diagnostics } = validateScene(order)
    assert.equal(diagnostics[0].code, 'E_PAYLOAD')
    assert.ok(diagnostics[0].location.startsWith(place), diagnostics[0].location)
  })

const state = (id, extra) => ({ id, inside: null, outside: false, ...extra })
const link = (from, to) => ({ id: from + '>' + to, from, to })
const view = (i, path, nodes, edges) => ({
  figureId: 'orders-v' + i, path, title: 'Orders', type: 'state', nodes, edges, groups: [],
})
const begin = 'start of diagram'
/** Placed opens a state diagram of its own. Both have a start, and the inner choice is called like a neighbor. */
const nested = () => ({
  version: 1,
  scope: 'orders',
  views: [
    view(0, 'orders', [state(begin, { mark: true }), state('placed', { inside: { type: 'state', count: 1 } }), state('paid')],
      [link(begin, 'placed'), link('placed', 'paid')]),
    view(1, 'orders.placed', [state(begin, { mark: true }), state('cart'), state('paid', { mark: true })],
      [link(begin, 'cart'), link('cart', 'paid')]),
  ],
})

test('marks belong to their own diagram, even when the one around it has the same IDs beside the opened state', () => {
  const index = nested()
  assert.deepEqual(value(decodeIndex(value(encodeIndex(index)))), nested())
  index.views[1].nodes[0].outside = true
  assert.equal(encodeIndex(index).ok, false)
})

test('a mark can’t be borrowed, and can’t be a borrowed part', () => {
  const borrow = (nodes) => {
    const index = nested()
    const cart = state('cart', { inside: { type: 'state', count: 1 } })
    index.views[1].nodes[1] = cart
    index.views.push(view(2, 'orders.placed.cart', [state('item'), ...nodes], []))
    return encodeIndex(index)
  }
  value(borrow([]))
  assert.equal(borrow([state('begin', { outside: true, same: 'orders.' + begin })]).ok, false)
  assert.equal(borrow([state('begin', { outside: true, same: 'orders.paid', mark: true })]).ok, false)
})

test('a state called like the choice beside the opened state is a state of its own', () => {
  const index = nested()
  const [outer, inner] = index.views
  outer.nodes[2].mark = true
  delete inner.nodes[2].mark
  outer.nodes[1].inside.count = 2
  assert.deepEqual(value(decodeIndex(value(encodeIndex(structuredClone(index))))), index)
})

/** Draws a link the other way, which leaves its distances right too. */
function turn({ points, distances }) {
  points.reverse()
  const length = distances.at(-1)
  distances.splice(0, distances.length, ...distances.map((d) => length - d).reverse())
}

test('a scene refuses a link out of an end, a link into a start and a mark at the wrong end of a link', () => {
  const at = (mark) => scene.nodes.find((node) => node.mark === mark).id
  for (const [mark, side] of [['end', 'to'], ['start', 'from']]) {
    const i = scene.edges.findIndex((edge) => edge[side] === at(mark))
    const turned = structuredClone(scene)
    const { from, to } = turned.edges[i]
    Object.assign(turned.edges[i], { from: to, to: from })
    for (const { routes } of Object.values(turned.layouts)) turn(routes[i])
    assert.deepEqual(validateScene(turned).diagnostics.map((d) => d.location), ['$.edges[' + i + ']'])
  }
  const marked = structuredClone(scene)
  marked.edges[0].ends = { from: 'arrow', to: 'none' }
  assert.deepEqual(validateScene(marked).diagnostics.map((d) => d.location), ['$.edges[0]'])
})
