/** Addresses that an author can use without declaring a view in an embedded body. */
import test from 'node:test'
import assert from 'node:assert/strict'
import { renamePart } from 'relay-diagrams/author'
import { compileDocument } from 'relay-diagrams/markdown'
import { validateDocument } from 'relay-diagrams/publish'
import { value } from './fixtures.mjs'

const markdown = `~~~mermaid
flowchart LR
shop
~~~

~~~mermaid
flowchart LR
mermaid pay {
flowchart LR
card
}
%%@relay 1
~~~`

test('a standalone figure keeps its address and counts when renaming an unnamed run after it', () => {
  const doc = value(compileDocument(markdown, { strict: true }))
  const [first, second] = doc.roots
  assert.equal(first.path, 'diagram')
  assert.equal(first.index, undefined)
  assert.deepEqual(second.index.views.map((v) => v.path), ['diagram-2', 'diagram-2.pay'])
  const rename = value(renamePart(doc, { root: 1, view: 'diagram-2', id: 'pay' }, 'charge'))
  assert.equal(rename.markdown, markdown.replace('mermaid pay', 'mermaid charge'))
})

test('an unnamed run keeps its index when its only embedded diagram fails', () => {
  const doc = value(compileDocument(markdown.replace('card', 'end')))
  assert.deepEqual(doc.diagnostics.map((d) => [d.code, d.path]), [['E_SYNTAX', 'diagram-2.pay']])
  assert.deepEqual(doc.roots[1].index.views.map((v) => v.path), ['diagram-2'])
})

test('a warning inside a body names the embedded view and its part in the outer fence', () => {
  const source = markdown.replace('flowchart LR\ncard', '---\ntitle: Other\n---\nflowchart LR\ncard')
  const { diagnostics } = value(validateDocument(source, { plain: true }))
  assert.deepEqual(diagnostics.map((d) => [d.code, d.block, d.path, d.pathRange.line]), [
    ['W_IGNORED', 2, 'diagram-2.pay', 8],
  ])
})

test('the 51st view across adjacent fences points to the part that exceeds the index limit', () => {
  const fence = (chart, path) => '~~~mermaid\nflowchart LR\n' + chart + '\n%%@relay 1\n%%@view ' + path + '\n~~~'
  const root = fence('a --> b --> c', 'shop "Shop"')
  const inside = Array.from({ length: 16 }, (_, i) => 'mermaid item' + i + ' {\nflowchart LR\nbin\n}')
  const branch = (id) => fence(inside.join('\n'), 'shop.' + id)
  const source = [root, branch('a'), branch('b'), branch('c')].join('\n\n')
  const doc = value(compileDocument(source))
  const [problem] = doc.diagnostics
  assert.equal(doc.roots[0].views.length, 50)
  assert.equal(problem.code, 'E_LIMIT')
  assert.match(problem.message, /50 views/)
  assert.equal(source.slice(problem.range.start, problem.range.end), 'item14')
})

test('a legend outside the embedded body needs a marker on the outer graph', () => {
  const source = markdown.replace('%%@relay 1', '%%@legend red "Offline"')
  const doc = value(compileDocument(source, { mode: 'marker' }))
  assert.deepEqual(doc.diagnostics.map((d) => [d.code, d.line, source.slice(d.range.start, d.range.end)]), [
    ['E_SYNTAX', 12, '%%@legend'],
  ])
})
