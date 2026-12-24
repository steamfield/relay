/** An ER diagram, from Markdown to the figure on a page. */
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { compile, renderFigure } from '@steamfield/relay'
import { validateScene } from '@steamfield/relay/payload'
import { prepareDocument } from '@steamfield/relay/publish'
import { renderMarkdown } from '@steamfield/relay/reader'
import { value } from './fixtures.mjs'
import { scene, source, view } from './er-fixtures.mjs'

const fence = (body) => '# Shop\n\n~~~mermaid\n' + body + '~~~\n'

test('a published scene can hold an ER diagram', () => {
  assert.deepEqual(value(validateScene(scene)), scene)
})

test('the order store compiles to its tables, fields and links, with a drawing for each width', async () => {
  const { layouts, version, metrics, focus, transcript, ...compiled } = value(await compile(source))
  assert.deepEqual(compiled, view)
  assert.ok(layouts.wide.width <= 1088 && layouts.wide.height <= 620, 'wide')
  assert.equal(layouts.compact.width, 302)
  for (const { boxes, routes } of Object.values(layouts))
    assert.deepEqual([boxes, routes].map((drawn) => drawn.length), [view.nodes.length, view.edges.length])
})

test('its figure draws the fields and the words at both ends, and says each link as a sentence', async () => {
  const html = value(renderFigure(value(await compile(source)), { instanceId: 'store' }))
  const drawings = [...html.matchAll(/<svg[\s\S]*?<\/svg>/g)].map(([svg]) => svg)
  assert.equal(drawings.length, 2)
  for (const [i, svg] of drawings.entries()) {
    // Beside a lane on a phone these words take two lines.
    const atEnds = i ? ['any number', 'one or', 'none'] : ['any number', 'one or none']
    for (const words of ['Customer', 'Order line', 'customer_id', 'datetime', 'places', ...atEnds])
      assert.ok(svg.includes('>' + words + '<'), words)
    assert.ok(!svg.includes('Where the receipt goes'))
  }
  const text = html.replace(/<svg[\s\S]*?<\/svg>/g, '')
  for (const said of [
    'email, string, no two the same: Where the receipt goes',
    'One Customer places any number of Order.',
    'Order line can’t exist without Order.',
  ])
    assert.ok(text.includes(said), said + '\n' + text)
})

test('a document draws a marked ER diagram, and an unmarked one only when it is asked to', async () => {
  const drawn = async (body, options) => value(await prepareDocument(fence(body), options)).roots.length
  assert.equal(await drawn(source + '%%@relay 1\n', {}), 1)
  assert.equal(await drawn(source, {}), 0)
  assert.equal(await drawn(source, { plain: true }), 1)
})

test('Read draws an ER diagram without the Relay line', async () => {
  const article = value(await renderMarkdown(fence(source), { instanceId: 'doc', plain: true }))
  assert.match(article.html, /data-node="payment"/)
  assert.deepEqual(article.diagnostics, [])
})
