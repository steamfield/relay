/** Directions and numbering after Mermaid splits a state, and what a flowchart says to a reader. */
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { compile, renderFigure, renderSvg } from '@steamfield/relay'
import { compileDocument } from '@steamfield/relay/markdown'
import { parse } from '@steamfield/relay/source'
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

for (const header of ['flowchart LR\na', 'sequenceDiagram\na->>b: hi', 'stateDiagram-v2\na --> b'])
  test('a comment inside accDescr is left out of a ' + header.split(/\W/, 1)[0], () => {
    const source = header + '\naccDescr {\nThe shop\n%% ask legal\nasks\n}'
    assert.deepEqual(value(parse(source)).accessible, { description: 'The shop asks' })
  })

for (const [when, first, second] of [
  ['after', 'a\n--\nb', 'c'], ['before', 'c', 'a\n--\nb'], ['as a group after', 'a\n--\nb', 'state c {\nd\n}'],
])
  test('a state written ' + when + ' the regions, in a block of its own, is refused at its name', () => {
    const source = 'stateDiagram-v2\nstate A {\n' + first + '\n}\nstate A {\n' + second + '\n}'
    const { diagnostics: [{ code, range }] } = parse(source)
    assert.deepEqual([code, source.slice(range.start, range.end)], ['E_UNSUPPORTED', 'c'])
  })

test('a class or a style on a mark gives one warning at each of them', () => {
  const source = 'stateDiagram-v2\nstate c <<choice>>\na --> c:::hot\nc --> b\nclassDef hot fill:red\n' +
    'class a,c hot\nstyle c fill:blue'
  const { warnings, styles } = value(parse(source))
  assert.deepEqual(warnings.map(({ code, message, range }) => [code, message, range.line]), [[
    'W_IGNORED', 'Relay ignores colors for starts, ends, choices, forks and joins. Lines 3, 6, 7.', 3,
  ]])
  assert.deepEqual([...styles.parts.keys()], ['a'])
})

test('a collapsed diagram inside a state is drawn, with a warning', () => {
  const source = '~~~mermaid\nstateDiagram-v2\nmermaid a["T"] {\nflowchart LR\nq --> r\n}\na --> b\n' +
    'a@{ view: collapsed }\n%%@relay 1\n%%@view shop "Shop"\n~~~\n'
  const { diagnostics } = value(compileDocument(source))
  assert.deepEqual(diagnostics.map(({ code, message, range }) => [code, message, range.line]), [[
    'W_IGNORED', 'Relay draws a state the same way with and without view: collapsed.', 7,
  ]])
})
