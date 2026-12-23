/** Directions and numbering after Mermaid splits a state, and what a flowchart says to a reader. */
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { compile, renderFigure, renderSvg } from 'relay-diagrams'
import { parse } from 'relay-diagrams/source'
import { value } from './fixtures.mjs'

test('each region keeps its own direction without changing the composite state', () => {
  const { groups } = value(parse('stateDiagram-v2\nstate A {\ndirection LR\nx\n--\ndirection BT\ny\n}'))
  assert.deepEqual(groups.map(({ id, direction }) => [id, direction]), [
    ['A', undefined], ['A region 1', 'LR'], ['A region 2', 'BT'],
  ])
})

test('a single occupied region leaves the states and their marks in the composite state', () => {
  const { nodes, groups } = value(parse('stateDiagram-v2\nstate A {\n--\n[*] --> x\n}'))
  assert.deepEqual(groups.map(({ id, nodes }) => [id, nodes]), [['A', ['start of A', 'x']]])
  assert.deepEqual(nodes.map(({ group }) => group), ['A', 'A'])
})

test('a flowchart description introduces the parts in the text version', async () => {
  const source = '---\ntitle: Orders\n---\nflowchart LR\naccTitle: Checkout\naccDescr: Paying by card\nShop\nBank'
  const diagram = value(await compile(source))
  const svg = value(renderSvg(diagram))
  assert.match(svg, /<title[^>]*>Checkout<\/title>/)
  const html = value(renderFigure(diagram, { instanceId: 'pay' }))
  assert.match(html, /<p class="relay-relations">Paying by card\. Shop, Bank<\/p>/)
})

test('a note about an empty composite state leaves it empty', () => {
  const source = 'stateDiagram-v2\na\nstate A {\n}\nnote right of A : About this group'
  const parsed = parse(source)
  assert.equal(parsed.ok, false)
  const [{ code, range }] = parsed.diagnostics
  assert.deepEqual([code, source.slice(range.start, range.end), range.line], ['E_UNSUPPORTED', 'A', 3])
})

test('an ignored inline class stays outside the range of a state description', () => {
  const source = 'stateDiagram-v2\na:::hot : Paid'
  const [{ label, labelRange }] = value(parse(source)).nodes
  assert.deepEqual([label, source.slice(labelRange.start, labelRange.end)], ['Paid', 'Paid'])
})

test('an empty note gives a warning and leaves its state in place', () => {
  const source = 'stateDiagram-v2\nnote right of a\n\nend note\nnote left of a : Paid'
  const { nodes, warnings } = value(parse(source))
  assert.deepEqual(nodes.map(({ id, label }) => [id, label]), [['a', 'a'], ['note 1', 'Paid']])
  assert.deepEqual(warnings.map(({ code, range }) => [code, range.line]), [['W_IGNORED', 2]])
})
