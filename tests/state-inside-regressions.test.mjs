/** Names and commands that could be mistaken for something in the surrounding diagram. */
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { renamePart } from 'relay-diagrams/author'
import { compileDocument } from 'relay-diagrams/markdown'
import { decodeIndex, encodeIndex } from 'relay-diagrams/payload'
import { value } from './fixtures.mjs'

const root = (body) =>
  '~~~mermaid\nstateDiagram-v2\n' + body + '\n%%@relay 1\n%%@view shop "Shop"\n~~~\n'
const documentOf = (markdown) => value(compileDocument(markdown, { strict: true }))

test('commands embedded in a composite state stay in the inner diagram', () => {
  const markdown = root(`state Active {
    mermaid paying {
      flowchart LR
      bank
      %%@relay 1
      %%@summary "Card payment"
    }
  }`)
  const { views } = documentOf(markdown).roots[0]
  assert.deepEqual(views.map(({ path, summary }) => [path, summary]), [
    ['shop', ''],
    ['shop.paying', 'Card payment'],
  ])
})

test('a quoted state called Active.1.start is one ID along a view path during rename', () => {
  const markdown = root('Active.1.start --> done') +
    '~~~mermaid\nflowchart LR\na\n%%@relay 1\n%%@view shop."Active.1.start"\n~~~\n'
  const part = { root: 0, view: 'shop', id: 'Active.1.start' }
  const renamed = value(renamePart(documentOf(markdown), part, 'ready'))
  assert.equal(renamed.markdown, root('ready --> done') +
    '~~~mermaid\nflowchart LR\na\n%%@relay 1\n%%@view shop.ready\n~~~\n')
})

test('a participant named like the state it opens from is local in the document and the index', () => {
  const markdown = root('state "Taking payment" as pay\npay --> done') +
    '~~~mermaid\nsequenceDiagram\n%%@relay 1\n%%@view shop.pay\npay->>bank: Charge\n~~~\n'
  const { views, index } = documentOf(markdown).roots[0]
  const { label, self, outside } = views[1].nodes[0]
  assert.deepEqual([label, self, outside], ['pay', undefined, false])
  assert.deepEqual(value(decodeIndex(value(encodeIndex(index)))), index)
  const forged = structuredClone(index)
  forged.views[1].nodes[0].self = true
  assert.equal(decodeIndex(JSON.stringify(forged)).ok, false)
})
