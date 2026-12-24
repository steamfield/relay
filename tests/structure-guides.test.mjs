import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import test from 'node:test'
import { compileDocument } from '@steamfield/relay/markdown'
import { parse } from '@steamfield/relay/source'
import { document, value } from './fixtures.mjs'

const { roots } = value(compileDocument(document('docs/author-guide')))

test('the author guide shows a state story in three steps', () => {
  const states = roots.flatMap(({ views }) => views).filter(({ type }) => type === 'state')
  assert.ok(states.some(({ story }) => story?.steps.length === 3))
})

test('each diagram type in the author guide opens another view or sits inside one', () => {
  const connected = roots.filter(({ views }) => views.length > 1).flatMap(({ views }) => views)
  const types = new Set(connected.map(({ type }) => type ?? 'flowchart'))
  assert.deepEqual(types, new Set(['flowchart', 'sequence', 'state', 'er', 'class']))
})

test('Language.md leaves no drawable diagram in a text fence', () => {
  const markdown = document('Language')
  const hidden = [...markdown.matchAll(/^```text\n([\s\S]*?)^```$/gm)]
    .filter(([, source]) => parse(source).ok)
    .map(({ index }) => markdown.slice(0, index).split('\n').length)
  assert.deepEqual(hidden, [], 'use mermaid at these lines')
})

for (const [count, source] of [
  ['8 states', `stateDiagram-v2
  [*] --> placed
  scale 350 width
  placed --> paid
  paid --> packing
  packing --> shipped
  shipped --> delivered
  delivered --> returned
  returned --> refunded
  placed --> cancelled`],
  ['6 tables', `erDiagram
  Order ||--|{ Item : contains
  Customer u--o{ Order : places
  Product ||--o{ Item : describes
  Order ||--o| Payment : has
  Payment ||--o| Refund : has`],
  ['6 classes', `classDiagram
  Customer --> Order
  callback Order "open"
  Order *-- Item
  Item --> Product
  Order ..> Payment
  Card --|> Payment`],
])
  test('npm run diagrams reports ' + count + ', both sizes and the warning', (t) => {
    const folder = mkdtempSync(join(tmpdir(), 'relay-diagrams-'))
    t.after(() => rmSync(folder, { recursive: true, force: true }))
    const file = join(folder, 'shop.md')
    writeFileSync(file, '```mermaid\n' + source + '\n```\n')
    const script = join(import.meta.dirname, '../scripts/author.mjs')
    const { status, stdout, stderr } = spawnSync(process.execPath, [script, file], { encoding: 'utf8' })
    assert.equal(status, 0, stderr || stdout)
    assert.equal(stderr, '')
    const size = '[1-9]\\d* x [1-9]\\d*'
    assert.match(stdout, new RegExp(' +' + count + ' +' + size + ' +phone ' + size))
    assert.deepEqual(stdout.match(/:\d+ warning W_[A-Z]+/g), [':4 warning W_IGNORED'])
  })
