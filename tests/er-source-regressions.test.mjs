/** ER source positions and lists where Mermaid allows more than one name. */
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { parse } from 'relay-diagrams/source'
import { value } from './fixtures.mjs'

test('a closing bracket in a quoted group title stays inside its source range', () => {
  const source = 'erDiagram\nsubgraph sales["Paid [orders]"]\ninvoice\nend'
  const [{ label, labelRange }] = value(parse(source)).groups
  assert.deepEqual([label, source.slice(labelRange.start, labelRange.end)], ['Paid [orders]', 'Paid [orders]'])
})

for (const line of ['style a, b fill:red', 'classDef hot, cold fill:red\nclass a,b cold'])
  test('a space between targets keeps the color in ' + line.split(' ')[0], () => {
    const { styles, warnings } = value(parse('erDiagram\na\nb\n' + line))
    assert.deepEqual(warnings, [])
    assert.deepEqual([...styles.parts].map(([id, paint]) => [id, paint.fill.color]), [
      ['a', 'red'], ['b', 'red'],
    ])
  })

test('a field has one mark per key in primary, foreign, unique order', () => {
  const [{ sections }] = value(parse('erDiagram\nitem {\nint id UK, fk, PK, FK\n}')).nodes
  assert.deepEqual(sections, [
    { kind: 'fields', rows: [{ type: 'int', name: 'id', keys: ['primary', 'foreign', 'unique'] }] },
  ])
})

test('a later alias leaves the label range at the first alias', () => {
  const source = 'erDiagram\norder\norder["Purchase"]\norder["Invoice"]'
  const [{ label, labelRange }] = value(parse(source)).nodes
  assert.deepEqual([label, source.slice(labelRange.start, labelRange.end)], ['Purchase', 'Purchase'])
})
