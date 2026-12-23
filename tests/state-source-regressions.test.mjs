/** State syntax at the boundary between Mermaid and Relay. */
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { parse, toView } from 'relay-diagrams/source'
import { value } from './fixtures.mjs'
import { source, view } from './state-fixtures.mjs'

test('the order gives the complete view before layout', () => {
  assert.deepEqual(value(toView(value(parse(source)))), view)
})

test('a multiline name and a written break in its subtitle keep both lines', () => {
  const body = 'stateDiagram\r\nstate "Order\r\nplaced" as a\r\na : Card\\napproved'
  const [state] = value(parse(body)).nodes
  assert.deepEqual([state.label, state.subtitle], ['Order\nplaced', 'Card\napproved'])
})

test('a subtitle command can replace a description with 80 characters', () => {
  const body = 'stateDiagram\nstate "Paid" as a\na : Done\n%%@relay 1\n%%@subtitle a "' + 'x'.repeat(80) + '"'
  assert.equal(value(parse(body)).nodes[0].subtitle, 'x'.repeat(80))
})

test('a description on the same line as a quoted name stays a subtitle', () => {
  const body = 'stateDiagram-v2\nstate "Paid #35;1" as paid : Card approved'
  const [state] = value(parse(body)).nodes
  assert.deepEqual([state.label, state.subtitle], ['Paid #1', 'Card approved'])
})

test('a repeated accessible title points at the one that exceeds the limit', () => {
  const body = 'stateDiagram-v2\naccTitle: Order\naccTitle: ' + 'a'.repeat(81) + '\nplaced'
  assert.deepEqual(parse(body).diagnostics.map(({ code, range }) => [code, range.line]), [['E_LIMIT', 3]])
})

test('a class after a quoted name is refused at the class separator', () => {
  const body = 'stateDiagram-v2\nstate "Paid" as paid:::hot'
  const [{ code, range }] = parse(body).diagnostics
  assert.deepEqual([code, body.slice(range.start, range.end)], ['E_UNSUPPORTED', ':::'])
})

test('a group called diagram cannot merge its start with the start of the whole diagram', () => {
  const body = 'stateDiagram\n[*] --> a\nstate diagram {\n[*] --> b\n}'
  const [{ code, range }] = parse(body).diagnostics
  assert.deepEqual([code, body.slice(range.start, range.end)], ['E_UNSUPPORTED', 'diagram'])
})

for (const [what, body, code, at] of [
  ['a composite state that links to itself', 'A --> A : again\nstate A {\nx\n}', 'E_UNSUPPORTED', 'A --> A : again'],
  ['a start that leads to an end', '[*] --> [*]', 'E_SYNTAX', 'stateDiagram-v2'],
  ['a choice alone', 'state c <<choice>>', 'E_SYNTAX', 'stateDiagram-v2'],
])
  test(what + ' is refused before it is laid out', () => {
    const source = 'stateDiagram-v2\n' + body
    const [{ code: given, range }] = parse(source).diagnostics
    assert.deepEqual([given, source.slice(range.start, range.end)], [code, at])
  })

for (const after of ['c : Is it paid?', 'state c {\nx\n}'])
  test('a choice that becomes an ordinary state gives a warning at its brackets: ' + after.slice(0, 7), () => {
    const source = 'stateDiagram-v2\nstate c <<choice>>\n' + after + '\na --> c'
    const warnings = value(parse(source)).warnings.map(({ code, range }) => [code, source.slice(range.start, range.end)])
    assert.deepEqual(warnings, [['W_IGNORED', '<<choice>>']])
  })
