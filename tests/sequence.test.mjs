/** A sequence diagram, from Markdown to the figure on a page. */
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { compile, renderFigure } from 'relay-diagrams'
import { prepareDocument } from 'relay-diagrams/publish'
import { renderMarkdown } from 'relay-diagrams/reader'
import { value } from './fixtures.mjs'
import { scene, source } from './sequence-fixtures.mjs'

const fence = (body) => '# Payments\n\n~~~mermaid\n' + body + '~~~\n'
const marked = source.replace('sequenceDiagram\n', 'sequenceDiagram\n  %%@relay 1\n')

test('a sequence compiles to one column for each participant and one line for each message', async () => {
  assert.deepEqual(value(await compile(source)), scene)
})

test('its figure has both drawings and lists the messages in order', async () => {
  const html = value(renderFigure(value(await compile(source)), { instanceId: 'pay' }))
  assert.deepEqual(
    [...html.matchAll(/data-layout="(\w+)"/g)].map(([, layout]) => layout),
    ['wide', 'compact'],
  )
  const text = html.replace(/<svg[\s\S]*?<\/svg>/g, '')
  const said = [
    'Checkout → Payments: Pay for order',
    'Payments → Card provider: Charge $42',
    'Card provider → Payments: Approved',
    'Payments → Checkout: Paid',
    'Card provider → Payments: Declined',
  ]
  const places = said.map((line) => text.indexOf(line))
  assert.ok(places.every((at) => at >= 0), text)
  assert.deepEqual(places, places.toSorted((a, b) => a - b))
})

test('a published document draws a marked sequence, and an unmarked one only when it is asked to', async () => {
  const drawn = async (body, options) => value(await prepareDocument(fence(body), options)).roots.length
  assert.equal(await drawn(marked, {}), 1)
  assert.equal(await drawn(source, {}), 0)
  assert.equal(await drawn(source, { plain: true }), 1)
})

test('Read draws a sequence without the Relay line', async () => {
  const article = value(await renderMarkdown(fence(source), { instanceId: 'doc', plain: true }))
  assert.match(article.html, /data-node="bank"/)
  assert.deepEqual(article.diagnostics, [])
})
