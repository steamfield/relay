/** A sequence diagram, from Markdown to the figure on a page. */
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { compile, renderFigure } from '@steamfield/relay'
import { decodeIndex } from '@steamfield/relay/payload'
import { prepareDocument } from '@steamfield/relay/publish'
import { renderMarkdown } from '@steamfield/relay/reader'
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

test('a message keeps every line its author wrote, in both drawings', async () => {
  const { layouts } = value(await compile('sequenceDiagram\na->>b: 1<br/>2<br/>3<br/>4<br/>5<br/>6<br/>7'))
  const written = ['1', '2', '3', '4', '5', '6', '7']
  assert.deepEqual([layouts.wide, layouts.compact].map((g) => g.routes[0].label.lines), [written, written])
})

test('a small drawing that has room for names only still compiles with a subtitle', async () => {
  const named = source.replace('sequenceDiagram\n', 'sequenceDiagram\n%%@relay 1\n%%@subtitle bank "Runs in Ohio"\n')
  const { layouts } = value(await compile(named))
  const subtitles = [layouts.wide, layouts.compact].map((g) => g.boxes.find((box) => box.id === 'bank').subtitle)
  assert.deepEqual(subtitles, [['Runs in Ohio'], []])
})

test('an accent typed as its own character survives beside a line break', async () => {
  const { layouts } = value(await compile('sequenceDiagram\na->>b: Cafe\u0301<br/>open'))
  assert.deepEqual(layouts.wide.routes[0].label.lines.map((line) => line.normalize('NFC')), ['Caf\u00e9', 'open'])
})

for (const line of ['accTitle:', 'accDescr:'])
  test(`${line} with nothing after it is left out`, async () => {
    assert.equal(value(await compile(source + '  ' + line + '\n')).accessible, undefined)
  })

test('a sequence that a part opens says its type in the index, and keeps its own limits', async () => {
  const messages = Array.from({ length: 41 }, (_, i) => `form->>bank: Try ${i + 1}`).join('\n')
  const outer = 'flowchart LR\nweb --> pay[Payments]\n%%@relay 1\n%%@view shop "Shop"\n'
  const inner = 'sequenceDiagram\n%%@relay 1\n%%@view shop.pay\n' + messages + '\n'
  const { roots } = value(await prepareDocument(fence(outer) + fence(inner).replace('# Payments\n\n', '\n'), { strict: true }))
  const [index] = roots.map(({ html }) => value(decodeIndex(/data-relay-index>([^<]+)/.exec(html)[1])))
  assert.deepEqual(index.views.map(({ type, edges }) => [type, edges.length]), [[undefined, 1], ['sequence', 41]])
})
