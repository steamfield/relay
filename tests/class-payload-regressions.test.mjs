/** Checks class links, method plates and the scope of a lollipop in a published diagram. */
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { decodeIndex, encodeIndex, validateScene } from 'relay-diagrams/payload'
import { scene } from './class-fixtures.mjs'
import { value } from './fixtures.mjs'

function refused(result, location) {
  assert.equal(result.ok, false)
  assert.deepEqual(result.diagnostics.map((d) => [d.code, d.location]), [['E_PAYLOAD', location]])
}

test('a plain link to a lollipop still needs a label', () => {
  const input = structuredClone(scene)
  const node = input.nodes[5]
  node.shape = 'round'
  delete node.sections
  const edge = input.edges[5]
  edge.ends.to = 'none'
  edge.label = 'is linked to'
  for (const layout of Object.values(input.layouts)) delete layout.boxes[5].sections
  assert.deepEqual(value(validateScene(input)), input)

  delete edge.relation
  edge.label = ''
  for (const layout of Object.values(input.layouts)) layout.routes[5].label = null
  refused(validateScene(input), '$.edges[5].label')
})

test('a class link without numbers omits the words and positions even when both drawings agree', () => {
  const input = structuredClone(scene)
  input.edges[1].endWords = {}
  for (const layout of Object.values(input.layouts)) layout.routes[1].ends = {}
  refused(validateScene(input), '$.edges[1].endWords')
})

test('the plate of a class with only methods starts below its subtitle', () => {
  const input = structuredClone(scene)
  input.layouts.compact.boxes[2].sections[0].plate = { y: 40, h: 68 }
  refused(validateScene(input), '$.layouts.compact.boxes[2].sections[0].plate')
})

test('a class can be borrowed from an earlier diagram, but a lollipop is local to its link', () => {
  const part = (id, fields) => ({ id, inside: null, outside: false, ...fields })
  const shop = {
    figureId: 'shop-v0', type: 'class', title: 'Shop', path: 'shop', groups: [],
    nodes: [
      part('Order', { inside: { type: 'class', count: 1 } }),
      part('Receipt'),
      part('interface 1', { note: true }),
    ],
    edges: [{ id: 'Order>interface 1', from: 'Order', to: 'interface 1' }],
  }
  const order = {
    figureId: 'shop-v1', type: 'class', title: 'Order', path: 'shop.Order', groups: [], edges: [],
    nodes: [part('Line'), part('Copy', { outside: true, same: 'shop.Receipt' })],
  }
  const index = { version: 1, scope: 'shop', views: [shop, order] }
  assert.deepEqual(value(decodeIndex(value(encodeIndex(index)))), index)

  order.nodes[1].same = 'shop.interface%201'
  refused(encodeIndex(index), '$.views[1].nodes')
})
