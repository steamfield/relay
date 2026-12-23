/** Parts that hold plans, and names that look like parts or tasks. */
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { compileDocument } from 'relay-diagrams/markdown'
import { parse } from 'relay-diagrams/source'
import { value } from './fixtures.mjs'

const fence = (...lines) => '~~~mermaid\n' + lines.join('\n') + '\n~~~\n'
const plan = (path) => fence('gantt', '%%@relay 1', '%%@view plan', '%%@changes a ' + path,
  'Move :a, 2027-01-04, 5d')

test('a part that holds a plan can itself change', () => {
  const shop = fence('flowchart LR', 'launch[Launch] --> bank', '%%@relay 1', '%%@view shop "Shop"')
  const inside = fence('gantt', '%%@relay 1', '%%@view shop.launch', 'Open :b, 2027-01-04, 1d')
  const { roots, diagnostics } = value(compileDocument(plan('shop.launch') + shop + inside))
  assert.deepEqual(diagnostics, [])
  assert.deepEqual(roots[0].views[0].plan.tasks[0].changes, {
    view: 'shop', parts: [{ id: 'launch', name: 'Launch' }], paths: [{ path: 'shop.launch', name: 'Launch' }],
  })
})

test('a class interface counts as a mark', () => {
  const shop = fence('classDiagram', 'API ()-- Store', '%%@relay 1', '%%@view shop "Shop"')
  const { diagnostics } = value(compileDocument(plan('shop."interface 1"') + shop))
  assert.deepEqual(diagnostics.map(({ code, message }) => [code, message]), [
    ['E_REFERENCE', 'A plan can’t change a mark.'],
  ])
})

test('the repair gives the first unnamed task with that name an ID', () => {
  const chart = ['gantt', '%%@relay 1', '%%@changes "Test" shop', 'Test :2027-01-04, 1d', 'Test :2d']
  const parsed = parse(chart.join('\n'))
  assert.equal(parsed.ok, false)
  assert.deepEqual(parsed.diagnostics.map(({ repair }) => repair), ['Write it as Test :test, 2027-01-04, 1d'])
})

test('a broken interior does not make the generated root name available', () => {
  const unnamed = fence('flowchart LR', 'mermaid launch["Launch"] {', 'flowchart LR', 'a -->', '}',
    'launch --> bank', '%%@relay 1')
  const { diagnostics } = value(compileDocument(plan('diagram.launch.a') + unnamed))
  assert.deepEqual(diagnostics.map(({ code, message }) => [code, message]), [
    ['E_SYNTAX', 'Expected a node id, got the end of the text.'],
    ['E_REFERENCE', 'No diagram in this document is called diagram.'],
  ])
})

test('a letter outside the basic multilingual plane counts once in a suggested name', () => {
  const shop = fence('classDiagram', 'class `𐐀a`', '%%@relay 1', '%%@view shop "Shop"')
  const { diagnostics } = value(compileDocument(plan('shop."𐐀b"') + shop))
  assert.deepEqual(diagnostics.map(({ repair }) => repair), ['Did you mean shop."𐐀a"?'])
})
