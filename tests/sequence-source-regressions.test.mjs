/** Cases where a sequence name differs from the text Mermaid gives the parser. */
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { parse } from 'relay-diagrams/source'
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
