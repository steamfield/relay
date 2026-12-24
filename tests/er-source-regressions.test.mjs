/** ER source positions and lists where Mermaid allows more than one name. */
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { compile } from '@steamfield/relay'
import { parse } from '@steamfield/relay/source'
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

test('a line break in a field’s comment becomes a space, and the diagram compiles', async () => {
  const source = 'erDiagram\nfile {\nstring path "C:\\new"\nstring note "one<br/>two"\n}'
  const [{ sections }] = value(parse(source)).nodes
  assert.deepEqual(sections[0].rows.map(({ comment }) => comment), ['C: ew', 'one two'])
  value(await compile(source))
})

test('a comment without words is allowed between tables and between fields', () => {
  const { nodes } = value(parse('erDiagram\n%%\n%% Orders\n%%\norder {\nint id\n%%\nint total\n}\n%%%\nbuyer'))
  assert.deepEqual(nodes.map(({ id, sections }) => [id, sections?.[0].rows.map(({ name }) => name)]), [
    ['order', ['id', 'total']], ['buyer', undefined],
  ])
})

for (const [what, body, code, at, repair] of [
  ['a link from a group to itself', 'subgraph g\na\nend\ng ||--|| g : x', 'E_UNSUPPORTED', 'g ||--|| g : x',
    'Link to a table in the group instead.'],
  ['fields on a table named like a group below it', 'g {\nint id\n}\nsubgraph g\na\nend', 'E_UNSUPPORTED', 'g',
    'Rename one of them.'],
  ['a second name for a table named like a group above it', 'subgraph g\na\nend\ng["Goods"]', 'E_UNSUPPORTED', 'g',
    'Rename one of them.'],
  ['an unfinished link above a comment', 'a ||--o{ b\n\n%% later', 'E_SYNTAX', 'b',
    'Write a relationship as a ||--o{ b : has.'],
  ['an unfinished link above a setting', 'a ||--o{ b\n%%{init: {}}%%', 'E_SYNTAX', 'b',
    'Write a relationship as a ||--o{ b : has.'],
  ['an empty table named like a group', 'g {}\nsubgraph g\na\nend', 'E_UNSUPPORTED', 'g', 'Rename one of them.'],
  ['a flowchart’s arrow', 'a --> b : x', 'E_SYNTAX', '--', 'Write a relationship as a ||--o{ b : has.'],
  ['an unquoted name of two words', 'a[Customer order]', 'E_SYNTAX', 'order',
    'Put the name in quotes, as in a["Customer order"].'],
  ['a group’s title without brackets', 'subgraph g - Goods\na\nend', 'E_SYNTAX', '-',
    'Put the title of a group in brackets, as in subgraph g["Goods"].'],
  ['a space in a field’s type', 'a {\ndecimal(10, 2) price\n}', 'E_SYNTAX', '2',
    'Write a field as int id, with no spaces in the type, as in decimal(10,2) price.'],
])
  test(what + ' is refused with a repair for ER diagrams', () => {
    const source = 'erDiagram\n' + body
    const { diagnostics } = parse(source)
    assert.deepEqual(
      diagnostics.map((given) => [given.code, source.slice(given.range.start, given.range.end), given.repair]),
      [[code, at, repair]],
    )
  })

test('erdiagram is pointed at the capital letter it needs', () => {
  const [{ range, repair }] = parse('erdiagram\na').diagnostics
  assert.deepEqual([range.start, range.end, repair], [0, 9, 'Write erDiagram with a capital D.'])
})
