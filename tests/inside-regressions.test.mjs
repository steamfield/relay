/** Cases where counting or renaming only the participants drawn in a sequence would give the wrong answer. */
import assert from 'node:assert/strict'
import test from 'node:test'
import { renamePart } from '@steamfield/relay/author'
import { compileDocument } from '@steamfield/relay/markdown'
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

test('a part repeated without a label keeps the name it has in the drawing above', () => {
  const root = shop.replace('buyer --> payments --> bank', 'buyer[Customer] --> payments[Payments] --> bank[bnk]\nlog[Audit log]')
  const inside = sequence('%%@same file shop.log', 'buyer->>payments: Pay', 'payments->>bank: Charge', 'payments->>file: Write')
  const doc = value(compileDocument(root + inside))
  assert.deepEqual(doc.diagnostics, [])
  assert.deepEqual(doc.roots[0].views[1].nodes.map(({ label }) => label), ['Customer', 'Payments', 'bnk', 'Audit log'])
  // The bank's name stays, even when it is the ID that changes.
  const { markdown } = value(renamePart(doc, { root: 0, view: 'shop', id: 'bank' }, 'acquirer'))
  assert.deepEqual(value(compileDocument(markdown)).roots[0].views[1].nodes.map(({ id, label }) => [id, label])[2], [
    'acquirer',
    'bnk',
  ])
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

const named = (...lines) => ['```mermaid', 'sequenceDiagram', ...lines, '```', ''].join('\n')
const rename = (markdown, id, next) =>
  renamePart(value(compileDocument(markdown)), { root: 0, view: 'shop', id }, next)

for (const [name, declaration] of [
  ['an alias', 'participant payments as Payments'],
  ['a type', 'participant payments@{ "type": "queue" }'],
])
  test('a participant with ' + name + ' can’t take a name with a space, and the error is about the name', () => {
    const lines = ['%%@relay 1', '%%@view shop "Shop"', declaration, 'buyer->>payments: Pay']
    const { ok, diagnostics } = rename(named(...lines), 'payments', 'Card payments')
    assert.deepEqual([ok, diagnostics.map(({ code }) => code)], [false, ['E_SYNTAX']])
    assert.match(diagnostics[0].message + diagnostics[0].repair, /\bshop\b/)
  })

const desk = (id, label = 'Desk') =>
  named(
    '%%@relay 1',
    '%%@view shop "Shop"',
    'box ' + label,
    'participant ' + id,
    'end',
    'box Office',
    'participant b',
    'end',
    id + '->>b: Go',
  )
test('a participant is renamed away from the name of its box, which keeps its heading', () => {
  assert.equal(value(rename(desk('Desk'), 'Desk', 'clerk')).markdown, desk('clerk'))
})

test('a participant can’t take the name of a box, because nothing could name the box any more', () => {
  const { ok, diagnostics } = rename(desk('clerk'), 'clerk', 'Office')
  assert.deepEqual([ok, diagnostics.map(({ code }) => code)], [false, ['E_CONFLICT']])
})

const grouped = (sequenceLines) =>
  ['```mermaid', 'flowchart LR', 'subgraph backend[Backend]', 'api --> db[(Orders)]', 'end', 'web --> api',
    '%%@relay 1', '%%@view shop "Shop"', '```', ''].join('\n') +
  named('%%@relay 1', '%%@view shop.backend', ...sequenceLines)

test('a sequence inside a group can’t borrow a part as the group itself', () => {
  const markdown = grouped(['%%@same backend shop.web', 'backend->>api: Go'])
  const { diagnostics } = value(compileDocument(markdown))
  assert.deepEqual(diagnostics.map(({ code, range }) => [code, markdown.slice(range.start, range.end)]), [
    ['E_CONFLICT', 'shop.web'],
  ])
})

test('a flowchart inside a sequence inside a group is told where the group itself comes from', () => {
  const markdown =
    grouped(['backend->>worker: Run']) +
    ['```mermaid', 'flowchart LR', 'step --> team', '%%@relay 1', '%%@view shop.backend.worker',
      '%%@same team shop.backend.backend', '```', ''].join('\n')
  const { diagnostics } = value(compileDocument(markdown))
  assert.deepEqual(diagnostics.map(({ code, repair }) => [code, repair]), [['E_REFERENCE', 'Use shop.backend.']])
})
