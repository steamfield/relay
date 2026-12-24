/** A class diagram, from Markdown to the figure on a page. */
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { compile, renderFigure } from '@steamfield/relay'
import { validateScene } from '@steamfield/relay/payload'
import { prepareDocument } from '@steamfield/relay/publish'
import { renderMarkdown } from '@steamfield/relay/reader'
import { value } from './fixtures.mjs'
import { scene, source, view } from './class-fixtures.mjs'

const fence = (body) => '# Shop\n\n~~~mermaid\n' + body + '~~~\n'

test('a published scene can hold a class diagram', () => {
  assert.deepEqual(value(validateScene(scene)), scene)
})

test('the order code compiles to its classes, members and links, with a drawing for each width', async () => {
  const { layouts, version, metrics, focus, transcript, ...compiled } = value(await compile(source))
  assert.deepEqual(compiled, view)
  assert.ok(layouts.wide.width <= 1088 && layouts.wide.height <= 620, 'wide')
  assert.equal(layouts.compact.width, 302)
  for (const { boxes, routes } of Object.values(layouts))
    assert.deepEqual([boxes, routes].map((drawn) => drawn.length), [view.nodes.length, view.edges.length])
})

test('its figure draws the members and what each link means, and says each link as a sentence', async () => {
  const html = value(renderFigure(value(await compile(source)), { instanceId: 'code' }))
  const drawings = [...html.matchAll(/<svg[\s\S]*?<\/svg>/g)].map(([svg]) => svg)
  assert.equal(drawings.length, 2)
  for (const svg of drawings)
    for (const words of ['PaymentMethod', 'interface', 'pay(amount)', 'Receipt', 'acts as', 'at least one', 'places'])
      assert.ok(svg.includes('>' + words + '<'), words)
  const text = html.replace(/<svg[\s\S]*?<\/svg>/g, '')
  for (const said of [
    'Card acts as PaymentMethod.',
    'At least one OrderLine is part of one Order.',
    'One Customer places any number of Order.',
    'each kind does it its own way',
  ])
    assert.ok(text.includes(said), said + '\n' + text)
})

test('a document draws a marked class diagram, and an unmarked one only when it is asked to', async () => {
  const drawn = async (body, options) => value(await prepareDocument(fence(body), options)).roots.length
  assert.equal(await drawn(source + '%%@relay 1\n', {}), 1)
  assert.equal(await drawn(source, {}), 0)
  assert.equal(await drawn(source, { plain: true }), 1)
})

test('Read draws a class diagram without the Relay line', async () => {
  const article = value(await renderMarkdown(fence(source), { instanceId: 'doc', plain: true }))
  assert.match(article.html, /data-node="PaymentMethod"/)
  assert.deepEqual(article.diagnostics, [])
})
