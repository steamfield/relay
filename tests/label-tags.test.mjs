/** Plain words and line breaks in Mermaid labels. */
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { compile } from '@steamfield/relay'
import { value } from './fixtures.mjs'

const flow = (body) => compile('flowchart TD\n' + body)
const name = async (text) => value(await flow('a["' + text + '"]')).nodes[0].label

test('formatting leaves its words, including unclosed tags and attributes', async () => {
  const tags = 'b strong i em u s del ins mark small big sub sup code kbd samp var tt span font center'
  const written = tags.split(' ').map((tag) => '<' + tag + '>' + tag + '</' + tag + '>').join(' ')
  assert.equal(await name(written + "<SpAn title='x > y'> here"), tags + ' here')
  assert.equal(await name('Web app<br/><i>NEW</i>'), 'Web app\nNEW')
  assert.equal(await name('CLI<br/><code>tool</code>'), 'CLI\ntool')
})

test('a token placeholder survives in the message and its caption', async () => {
  const message = 'POST /things (Authorization: Bearer <JWT>)'
  const scene = value(await compile('sequenceDiagram\n%%@relay 1\nC->>M: ' + message))
  assert.equal(scene.edges[0].label, message)
  assert.equal(scene.story.steps[0].caption, 'C to M: POST /things (Authorization: Bearer <JWT>)')
})

test('comparisons and entity-encoded tags stay literal', async () => {
  assert.equal(await name('< a < b <3 &lt;b&gt; <Word> <order_id> <task-id>'), '< a < b <3 <b> <Word> <order_id> <task-id>')
})

test('quoted, bare and settings labels preserve written and real breaks', async () => {
  const scene = value(await flow(String.raw`a["Graph Router\n/v1/graph/*"]
b[Graph Router\n/v1/graph/*]
c["Graph Router
/v1/graph/*"]
d@{ label: "Graph Router\n/v1/graph/*" }`))
  assert.deepEqual(scene.nodes.map((n) => n.label), Array(4).fill('Graph Router\n/v1/graph/*'))
})

for (const text of ['<a href=x>', '<img>', '<script>', '<ul>', '<div>', '<script', '<i\nclass=x>', '<i> </i>'])
  test('refuses ' + JSON.stringify(text) + ' at the label', async () => {
    const written = 'flowchart TD\na["' + text + '"]'
    const refused = await compile(written)
    assert.equal(refused.ok, false)
    assert.deepEqual(refused.diagnostics.map(({ code, range }) =>
      [code, written.slice(range.start, range.end)]), [['E_UNSUPPORTED', text.split('\n')[0]]])
  })

test('a group title must still fit on one line', async () => {
  for (const split of ['\\n', '\n', '<br/>']) {
    const refused = await flow('subgraph g["One' + split + 'two"]\na\nend')
    assert.equal(refused.ok, false)
    assert.equal(refused.diagnostics[0].code, 'E_UNSUPPORTED')
  }
})
