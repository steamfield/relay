/** Addresses that an author can use without declaring a view in an embedded body. */
import test from 'node:test'
import assert from 'node:assert/strict'
import { renamePart } from '@steamfield/relay/author'
import { compileDocument } from '@steamfield/relay/markdown'
import { validateDocument } from '@steamfield/relay/publish'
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
  assert.deepEqual(second.index.views.map((v) => [v.path, v.title]), [
    ['diagram-2', 'Overview'],
    ['diagram-2.pay', 'pay'],
  ])
  assert.equal(second.views[0].title, 'Overview')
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

const fence = (body) => '~~~mermaid\n' + body + '\n~~~'
const embed = (id, body) => 'mermaid ' + id + ' {\n' + body + '\n}'
const shop = (body) => fence('flowchart LR\n' + body + '\n%%@relay 1\n%%@view shop "Shop"')

test('a participant name that looks like the start of a block hides no commands', () => {
  const source = fence(
    'sequenceDiagram\nparticipant a as #59; mermaid foo {\n%%@relay 1\n%%@view test "Example"\na->>b: Hi',
  )
  const { roots } = value(compileDocument(source, { mode: 'marker' }))
  assert.deepEqual(roots.map((r) => r.path), ['test'])
})

test('an unclosed block under a marker is an error in a document that draws only marked diagrams', () => {
  const doc = value(compileDocument(shop(embed('pay', 'sequenceDiagram\na->>b: Start {')), { mode: 'marker' }))
  assert.deepEqual(doc.diagnostics.map((d) => [d.code, d.line]), [['E_SYNTAX', 3]])
  assert.match(doc.diagnostics[0].repair, /opens another level/)
})

test('a name that is too long closes only the diagram it is in', () => {
  const long = embed('bad', 'flowchart LR\na["' + 'x'.repeat(301) + '"]')
  const doc = value(compileDocument(shop(long + '\n' + embed('good', 'flowchart LR\nok'))))
  assert.deepEqual(doc.roots[0].views.map((v) => v.path), ['shop', 'shop.good'])
  assert.deepEqual(doc.diagnostics.map((d) => [d.code, d.path, d.line]), [['E_LIMIT', 'shop.bad', 5]])
})

for (const host of ['markdown-it', 'remark'])
  test('a body in a list indented with tabs starts at its own first line with ' + host, () => {
    const source = '- ~~~mermaid\n\tflowchart LR\n\tmermaid pay {\n\tflowchart LR\n\tcard\n\t}\n\t~~~'
    const { range } = value(compileDocument(source, { host })).roots[0].views[1]
    assert.deepEqual([range.line, source.slice(range.start, range.end)], [4, 'flowchart LR\n\tcard'])
  })

test('a warning for several lines names them as the Markdown counts them', () => {
  const linesIn = (body) => {
    const { diagnostics } = value(compileDocument('# Shop\n\n```mermaid\n' + body + '\n```'))
    return diagnostics.map(({ line, message }) => [line, /[Ll]ines? ([\d, ]+)\.$/.exec(message)?.[1]])
  }
  const inside = (body) => 'flowchart LR\nmermaid pay {\n' + body + '\n}'
  const orders = 'sequenceDiagram\nA->>B: Order #42\nB->>A: Order #43'
  const clicks = 'flowchart LR\na-->b\nclick a call go()\nclick b call go()'
  const spacers = 'flowchart LR\na-->b\na ~~~|One| b\na ~~~|Two| b'
  const icons = 'flowchart LR\na@{ icon: "x" }\nb@{ icon: "y" }'
  assert.deepEqual(linesIn(orders), [[5, '5, 6']])
  assert.deepEqual(linesIn(inside(orders)), [[7, '7, 8']])
  assert.deepEqual(linesIn(clicks), [[6, '6, 7']])
  assert.deepEqual(linesIn(inside(clicks)), [[8, '8, 9']])
  assert.deepEqual(linesIn(inside(spacers)), [[8, '8, 9']])
  assert.deepEqual(linesIn(inside(icons)), [[7, '7, 8']])
})
