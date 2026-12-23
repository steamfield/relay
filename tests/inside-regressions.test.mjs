/** Cases where counting or renaming only the participants drawn in a sequence would give the wrong answer. */
import assert from 'node:assert/strict'
import test from 'node:test'
import { renamePart } from 'relay-diagrams/author'
import { compileDocument } from 'relay-diagrams/markdown'
import { value } from './fixtures.mjs'

const shop = `\`\`\`mermaid
flowchart LR
buyer --> payments --> bank
%%@relay 1
%%@view shop "Shop"
\`\`\`
`

const sequence = (...lines) =>
  ['```mermaid', 'sequenceDiagram', '%%@relay 1', '%%@view shop.payments', ...lines, '```', ''].join('\n')

test('a sequence with only neighbors opens with its count of messages', () => {
  const markdown = shop + sequence('buyer->>bank: Approve')
  const { diagnostics, roots } = value(compileDocument(markdown))
  assert.deepEqual(diagnostics, [])
  assert.deepEqual(roots[0].index.views[0].nodes[1].inside, { type: 'sequence', count: 1 })
})

test('a participant cannot borrow another identity for the opened part', () => {
  const markdown = shop + sequence('%%@same payments shop.bank', 'buyer->>payments: Pay')
  const { diagnostics } = value(compileDocument(markdown))
  assert.deepEqual(diagnostics.map(({ code, range }) => [code, markdown.slice(range.start, range.end)]), [
    ['E_CONFLICT', 'shop.bank'],
  ])
})

test('a name that breaks an arrow is refused even before the participant sends a message', () => {
  const markdown = shop + sequence('participant desk', 'buyer->>payments: Pay')
  const doc = value(compileDocument(markdown))
  const renamed = renamePart(doc, { root: 0, view: 'shop.payments', id: 'desk' }, 'a+b')
  assert.equal(renamed.ok, false)
  assert.deepEqual(renamed.diagnostics.map(({ code, range }) => [code, markdown.slice(range.start, range.end)]), [
    ['E_SYNTAX', 'desk'],
  ])
})
