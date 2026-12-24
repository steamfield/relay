/** Cases where a sequence name differs from the text Mermaid gives the parser. */
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { compileDocument } from '@steamfield/relay/markdown'
import { parse } from '@steamfield/relay/source'
import { value } from './fixtures.mjs'

test('an implicit participant displays a decoded name and keeps its written range', () => {
  const source = 'sequenceDiagram\nshop->>desk #35;1: Call'
  const { nodes, edges } = value(parse(source))
  const { range, label, id } = nodes[1]
  assert.deepEqual([label, source.slice(range.start, range.end)], ['desk #1', 'desk #35;1'])
  assert.equal(edges[0].to, id)
})

test('ignored participant icons give one warning with both lines and the first key', () => {
  const source = 'sequenceDiagram\nparticipant alice@{icon: shop}\nparticipant bob@{icon: bank}'
  const { warnings } = value(parse(source))
  assert.equal(warnings.length, 1)
  const [{ range, code, message }] = warnings
  assert.deepEqual([code, source.slice(range.start, range.end)], ['W_IGNORED', 'icon'])
  assert.match(message, /2, 3/)
})

test('a title and the words for a screen reader are decoded and read as one paragraph', () => {
  const words = 'title: Order #35;1\naccTitle: Paying & shipping\naccDescr {\n  The shop asks\n  the bank #35;2\n}\n'
  const { title, accessible } = value(parse('sequenceDiagram\n' + words + 'a->>b: Hi'))
  assert.deepEqual([title, accessible], [
    'Order #1',
    { title: 'Paying & shipping', description: 'The shop asks the bank #2' },
  ])
})

test('a # right before a word warns that it cuts the text off, and one before a space is a comment', () => {
  const source = [
    'sequenceDiagram', 'participant a as Shop #1', 'a->>b: Order #42 paid', 'b->>a: Order #35;42',
    'Note over a: Paid # not shown', 'loop Try #2', 'a->>b: Hi', 'end',
  ].join('\n')
  const { warnings } = value(parse(source))
  assert.equal(warnings.length, 1)
  const [{ code, message, repair, range }] = warnings
  assert.deepEqual([code, source.slice(range.start, range.end)], ['W_IGNORED', '#1'])
  assert.match(message, /2, 3, 6/)
  assert.match(repair, /#35;/)
})

for (const [setting, limit] of [['title', 80], ['accTitle', 80], ['accDescr', 300]])
  test(`${setting} can have ${limit} characters, and one more is an error at its line`, () => {
    const source = (length) => `sequenceDiagram\n${setting}: ${'x'.repeat(length)}\na->>b: Hi`
    assert.equal(parse(source(limit)).ok, true)
    const [{ code, range }] = parse(source(limit + 1)).diagnostics
    assert.deepEqual([code, range.line], ['E_LIMIT', 2])
  })

test('a # that cuts a title, a heading, a box or a menu address warns at the text it takes', () => {
  for (const [body, line, cut] of [
    ['title: Ticket #42\na->>b: Hi', 2, '#42'],
    ['box green Team #42\nparticipant a\nend', 2, '#42'],
    ['box #42 Team\nparticipant a\nend', 2, '#42 Team'],
    ['loop #2 tries\na->>b: Hi\nend', 2, '#2 tries'],
    ['alt Paid\na->>b: Hi\nelse #2 failed\na->>b: No\nend', 4, '#2 failed'],
    ['a->>b: Hi\nlink a: Docs @ https://example.org/pay#faq', 3, '#faq'],
  ]) {
    const source = 'sequenceDiagram\n' + body
    const { warnings } = value(parse(source))
    assert.deepEqual(
      warnings.map(({ code, range }) => [code, range.line, source.slice(range.start, range.end)]),
      [['W_IGNORED', line, cut]],
      body,
    )
    assert.match(warnings[0].repair, /#35;/)
  }
})

test('a # that cuts an alias in settings asks for quotes, where an entity code would be a comment too', () => {
  const source = 'sequenceDiagram\nparticipant a@{ alias: Shop #42 }\na->>b: Hi'
  const [{ range, repair }, ...others] = value(parse(source)).warnings
  assert.deepEqual([range.line, range.column, others], [2, 29, []])
  assert.match(repair, /double quotes/)
  const quoted = value(parse(source.replace('Shop #42', '"Shop #42"')))
  assert.deepEqual([quoted.nodes[0].label, quoted.warnings], ['Shop #42', []])
})

test('only the first wrap: or nowrap: is a setting, and a second one is text', () => {
  const { edges, sequence } = value(
    parse('sequenceDiagram\na->>b: wrap: nowrap: timeout\na->>b::nowrap:wrap: later\nNote over a: wrap: nowrap: slow'),
  )
  assert.deepEqual(edges.map(({ label }) => label), ['nowrap: timeout', 'wrap: later'])
  assert.equal(sequence.items[2].text, 'nowrap: slow')
})

test('a tab inside a name is refused at the name, and an unmarked fence stays with its host', () => {
  for (const [body, line, column] of [
    ['A\tB->>C: hi', 3, 1],
    ['participant A\tB', 3, 13],
    ['C->>C: hi\nNote over A\tB: hi', 4, 11],
  ]) {
    const [{ code, range }] = parse('sequenceDiagram\n%%@relay 1\n' + body).diagnostics
    assert.deepEqual([code, range.line, range.column, range.endColumn], ['E_UNSUPPORTED', line, column, column + 3])
  }
  const { roots, diagnostics } = value(compileDocument('```mermaid\nsequenceDiagram\nA\tB->>C: hi\n```'))
  assert.deepEqual([roots.length, diagnostics.map(({ code, severity }) => [code, severity])],
    [0, [['E_UNSUPPORTED', 'warning']]])
})
