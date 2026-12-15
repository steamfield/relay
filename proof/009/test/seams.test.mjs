/** Check isolation and positioning across the two private contracts. */
import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { compileDocument } from '../source/document.mjs'
import { layout } from '../geometry/layout.mjs'
import { pair } from '../../poc/test/fixture.mjs'
const read = (name) => readFileSync(new URL('../../../Examples/' + name + '.md', import.meta.url), 'utf8')
test('same-name roots preserve their distinct Orders views', () => {
  const { roots, diagnostics } = compileDocument(read('shop') + '\n\n' + read('platform'))
  assert.deepEqual(diagnostics, [])
  assert.notEqual(roots[0].id, roots[1].id)
  assert.deepEqual(
    roots.map((root) => root.views.map((v) => [v.path, v.nodes.filter((n) => !n.outside).length])),
    [
      [
        ['shop', 4],
        ['shop.payments', 2],
        ['shop.payments.retry', 2],
        ['shop.orders', 3],
      ],
      [
        ['shop', 23],
        ['shop.orders', 6],
        ['shop.orders.payclient', 4],
      ],
    ],
  )
})
test('a simple chain keeps its route and targets in a 288px column', async () => {
  const { boxes, width, routes } = await layout(
    {
      ...pair,
      path: 'demo',
      direction: 'LR',
      groups: [],
      nodes: pair.nodes.map((n) => ({ ...n, owners: [], shape: 'square' })),
    },
    288,
  )
  assert.ok(width <= 288)
  assert.deepEqual(
    boxes.map((b) => [b.id, b.lines]),
    [
      ['a', ['Orders']],
      ['b', ['Payments']],
    ],
  )
  assert.deepEqual(
    routes.map((r) => r.key),
    ['a>b'],
  )
  assert.ok(routes[0].label)
})
