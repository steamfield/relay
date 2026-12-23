/** Renames that would leave a broken plan or a task ID the reader can't use. */
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { renamePart } from 'relay-diagrams/author'
import { compileDocument } from 'relay-diagrams/markdown'
import { document, value } from './fixtures.mjs'

test('a broken plan about the bank stops a rename of payments in the same shop', () => {
  const markdown = [
    '```mermaid',
    'flowchart LR',
    'payments --> bank',
    '%%@relay 1',
    '%%@view shop "Shop"',
    '```',
    '',
    'The plan.',
    '',
    '```mermaid',
    'gantt',
    '%%@relay 1',
    '%%@view plan',
    'Move :move, 2027-13-01, 1d',
    '%%@changes move shop.bank',
    '```',
  ].join('\n')
  const compiled = value(compileDocument(markdown))
  const rename = renamePart(compiled, { root: 0, view: 'shop', id: 'payments' }, 'charges')
  assert.equal(rename.ok, false)
  const [{ code, range }] = rename.diagnostics
  assert.deepEqual([code, markdown.slice(range.start, range.end)], ['E_SYNTAX', '2027-13-01'])
})

test('an unfinished path in a broken plan still identifies the shop', () => {
  const markdown = document('Examples/plan')
    .replace('shop.payments shop.bank', 'shop.payments.')
    .replace('%%@changes retries shop.payments', '')
  const compiled = value(compileDocument(markdown))
  const rename = renamePart(compiled, { root: 0, view: 'shop', id: 'payments' }, 'charges')
  assert.equal(rename.ok, false)
  const [{ code, range }] = rename.diagnostics
  assert.deepEqual([code, markdown.slice(range.start, range.end)], ['E_SYNTAX', 'shop.payments.'])
})

test('a character code in a new task ID is refused at its declaration', () => {
  const markdown = 'gantt\nMove :move, 2027-01-04, 1d'
  const compiled = value(compileDocument(markdown, { mode: 'direct' }))
  const rename = renamePart(compiled, { root: 0, view: 'diagram', id: 'move' }, 'a#35;b')
  assert.equal(rename.ok, false)
  const [{ code, message, range }] = rename.diagnostics
  assert.deepEqual([code, message, markdown.slice(range.start, range.end)],
    ['E_SYNTAX', 'Mermaid reads part of this task ID as syntax.', 'move'])
})
