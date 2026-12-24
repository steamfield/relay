/** A state diagram, from Markdown to the figure on a page. */
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { compile, renderFigure } from '@steamfield/relay'
import { validateScene } from '@steamfield/relay/payload'
import { prepareDocument } from '@steamfield/relay/publish'
import { renderMarkdown } from '@steamfield/relay/reader'
import { value } from './fixtures.mjs'
import { scene, source, view } from './state-fixtures.mjs'

const fence = (body) => '# Orders\n\n~~~mermaid\n' + body + '~~~\n'

test('a published scene can hold a state diagram', () => {
  assert.deepEqual(value(validateScene(scene)), scene)
})

test('an order compiles to its states, marks and links, with a drawing for each width', async () => {
  const { layouts, version, metrics, focus, transcript, ...compiled } = value(await compile(source))
  assert.deepEqual(compiled, view)
  for (const { boxes, routes, groups } of Object.values(layouts))
    assert.deepEqual(
      [boxes, routes, groups].map((drawn) => drawn.length),
      [view.nodes.length, view.edges.length, view.groups.length],
    )
})

test('a phone keeps the short way out beside its choice, and one short enough for 288 px too', async () => {
  const body = 'stateDiagram-v2\n[*] --> Paid\nstate c <<choice>>\nPaid --> c\nc --> Sent : in stock\nc --> Refunded : sold out'
  const { boxes, width } = value(await compile(body)).layouts.compact
  const [sent, refunded] = ['Sent', 'Refunded'].map((id) => boxes.find((box) => box.id === id))
  assert.equal(width, 328)
  assert.ok(refunded.x > sent.x + sent.w && refunded.y < sent.y)
})

test('its figure draws the names and says each link as a sentence', async () => {
  const html = value(renderFigure(value(await compile(source)), { instanceId: 'order' }))
  const drawings = [...html.matchAll(/<svg[\s\S]*?<\/svg>/g)].map(([svg]) => svg)
  assert.equal(drawings.length, 2)
  for (const svg of drawings) {
    for (const words of ['Placed', 'Packing', 'Refunded', 'Shipping', 'card approved', 'in stock', 'sold out'])
      assert.ok(svg.includes('>' + words + '<'), words)
    // A mark's name is for screen readers. The legend says what it means.
    for (const name of ['Start', 'End', 'Choice']) assert.ok(!svg.includes('>' + name + '<'), name)
  }
  const text = html.replace(/<svg[\s\S]*?<\/svg>/g, '')
  const said = ['It starts at Placed.', 'After Placed (card approved), one or the other: Shipping if in stock, Refunded if sold out.', 'Refunded is an end.']
  for (const sentence of said) assert.ok(text.includes(sentence), sentence + '\n' + text)
})

test('a document draws a marked state diagram, and an unmarked one only when it is asked to', async () => {
  const drawn = async (body, options) => value(await prepareDocument(fence(body), options)).roots.length
  assert.equal(await drawn(source + '%%@relay 1\n', {}), 1)
  assert.equal(await drawn(source, {}), 0)
  assert.equal(await drawn(source, { plain: true }), 1)
})

test('Read draws a state diagram without the Relay line', async () => {
  const article = value(await renderMarkdown(fence(source), { instanceId: 'doc', plain: true }))
  assert.match(article.html, /data-node="refunded"/)
  assert.deepEqual(article.diagnostics, [])
})
