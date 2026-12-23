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
