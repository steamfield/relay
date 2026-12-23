/** Mermaid's sequence specs at 13.0.0. The sources and license live in tests/mermaid/. */
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { parseSequence } from '@mermaid-js/diagram-sequence/language'
import { parse } from 'relay-diagrams/source'
import specs from './mermaid/sequence-v12-specs.json' with { type: 'json' }

// Mermaid keeps the spelling of a line break in the model. Relay gives the drawing a newline.
const lines = (text) => text.replace(/<br\s*\/?>/gi, '\n')

function messages(statements) {
  return statements.flatMap((statement) => {
    if (statement.kind === 'fragment')
      return statement.sections.flatMap((branch) => messages(branch.statements))
    if (statement.kind === 'rect') return messages(statement.statements)
    if (statement.kind === 'message') return [[statement.from, statement.to, lines(statement.text)]]
    return []
  })
}

function messageKeys(items) {
  return items.flatMap((item) => {
    if (item.type === 'block') return item.branches.flatMap((branch) => messageKeys(branch.items))
    if (item.type === 'ground') return messageKeys(item.items)
    return item.type === 'message' ? [item.key] : []
  })
}

function refusal(source, parsed, error) {
  assert.equal(parsed.diagnostics.length, 1)
  const [{ code, severity, range, message, repair }] = parsed.diagnostics
  assert.equal(severity, 'error')
  assert.ok(message && repair)
  const { start, end, line, column } = range
  assert.ok(0 <= start && start < end && end <= source.length)
  const token = source.slice(start, end)
  assert.equal(token, token.trim())
  assert.equal(line, source.slice(0, start).split('\n').length)
  assert.equal(column, start - source.lastIndexOf('\n', start - 1))
  if (error) {
    assert.equal(code, 'E_SYNTAX')
    // In #98 Mermaid points just past the file. Relay marks the last visible character.
    if (error.range.start === error.range.end) {
      const last = source.trimEnd().length
      assert.deepEqual([start, end], [last - 1, last])
    } else assert.deepEqual([start, end], [error.range.start, error.range.end])
    return
  }
  assert.ok(['E_LIMIT', 'E_UNSUPPORTED'].includes(code), code)
  assert.ok(start >= source.indexOf('sequenceDiagram') + 'sequenceDiagram'.length)
  assert.doesNotMatch(token, /[\r\n]/)
  if (code === 'E_LIMIT') assert.match(message, /\d/)
  else {
    assert.ok(message.toLowerCase().includes(token.toLowerCase()), message + ' at ' + token)
    if (/^\w/.test(token)) assert.doesNotMatch(source[start - 1], /\w/)
    if (/\w$/.test(token)) assert.doesNotMatch(source[end] ?? '', /\w/)
  }
}

for (const { id, source } of specs)
  test('Mermaid’s ' + id + ' keeps participants and messages in order or names the problem', () => {
    const { model, diagnostics } = parseSequence(source)
    const error = diagnostics.find(({ severity }) => severity === 'error')
    const parsed = parse(source)
    if (!parsed.ok) return refusal(source, parsed, error)

    assert.equal(error, undefined, error?.message)
    const { nodes, edges, sequence } = parsed.value
    assert.deepEqual(
      nodes.map(({ id, label }) => [id, label]),
      model.participants.map(({ id, label }) => [id, lines(label)]),
    )
    assert.deepEqual(edges.map(({ from, to, label }) => [from, to, label]), messages(model.statements))
    assert.deepEqual(messageKeys(sequence.items), edges.map(({ id }) => id))
  })
