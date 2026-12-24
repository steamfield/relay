/** Publishing, opening and editing several diagrams that share one Markdown fence. */
import test from 'node:test'
import assert from 'node:assert/strict'
import { build } from 'esbuild'
import { chromium } from 'playwright-core'
import { unified } from 'unified'
import { VFile } from 'vfile'
import remarkParse from 'remark-parse'
import remarkRehype from 'remark-rehype'
import stringify from 'rehype-stringify'
import { partAt, renamePart } from '@steamfield/relay/author'
import { compileDocument, editBlock, tokenAt } from '@steamfield/relay/markdown'
import { prepareDocument, remarkRelay } from '@steamfield/relay/publish'
import { renderMarkdown } from '@steamfield/relay/reader'
import { webServer } from '../scripts/web/server.mjs'
import { value } from './fixtures.mjs'

const orders = `Orders

> - ~~~mermaid
>   flowchart LR
>   cart[Cart]
>   mermaid pay["Payments"] {
>   flowchart TB
>   cart --> api[Pay API]
>   api --> bank
>   %%@relay 1
>   %%@kind api worker
>   }
>   cart --> pay
>   api[Main API]
>   %%@relay 1
>   %%@view shop "Shop"
>   ~~~

After.`.replaceAll('\n', '\r\n')

const documentOf = () => value(compileDocument(orders, { strict: true }))

function checkRanges([outer, inner]) {
  const fence = { start: 14, end: 286, line: 3, column: 5, endLine: 17, endColumn: 8 }
  assert.deepEqual(outer.range, fence)
  assert.deepEqual(outer.fence, fence)
  assert.deepEqual(inner.fence, fence)
  const { start, end, line, column } = inner.range
  assert.deepEqual([start, line, column], [95, 7, 5])
  assert.equal(
    orders.slice(start, end).trimEnd(),
    ['flowchart TB', 'cart --> api[Pay API]', 'api --> bank', '%%@relay 1', '%%@kind api worker']
      .join('\r\n>   '),
  )
}

test('parsed views distinguish the whole quoted fence from the body in it', () => {
  const { roots, blocks } = documentOf()
  assert.deepEqual(blocks.map((b) => b.disposition), ['selected'])
  checkRanges(roots[0].views)
})

test('prepared views retain the original ranges for readers', async () => {
  const { roots } = value(await prepareDocument(orders, { strict: true }))
  checkRanges(roots[0].views)
})

test('a cursor on the embed head names the outer part and skips its title', () => {
  const doc = documentOf()
  const { root, view, id, range } = partAt(doc, 73)
  assert.deepEqual([root, view, id, range.start, range.end], [0, 'shop', 'pay', 72, 75])
  assert.equal(partAt(doc, 79), undefined)
})

test('the cursor and a literal token in the fence find the same inner part in a quoted list', () => {
  const doc = documentOf()
  const token = value(tokenAt(orders, doc.host, 0, 72, 75))
  const range = { start: 122, end: 125, line: 8, column: 14, endColumn: 17 }
  assert.equal(token.text, 'api')
  assert.deepEqual(token.range, range)
  assert.deepEqual(partAt(doc, 123), { root: 0, view: 'shop.pay', id: 'api', range })
})

test('renaming a local part updates its links and command and leaves the same outer ID alone', () => {
  const doc = documentOf()
  const { markdown, edits } = value(renamePart(doc, partAt(doc, 183), 'gateway'))
  assert.deepEqual(edits.map(({ range, text }) => [range.start, range.end, text]), [
    [122, 125, 'gateway'],
    [140, 143, 'gateway'],
    [182, 185, 'gateway'],
  ])
  assert.equal(
    markdown,
    orders
      .replace('api[Pay API]', 'gateway[Pay API]')
      .replace('api --> bank', 'gateway --> bank')
      .replace('kind api', 'kind gateway'),
  )
})

test('renaming a neighbor interleaves the inner and outer edits in source order exactly once', () => {
  const doc = documentOf()
  const { markdown, edits } = value(renamePart(doc, partAt(doc, 114), 'basket'))
  assert.deepEqual(edits.map(({ range }) => [range.start, range.end]), [[48, 52], [113, 117], [205, 209]])
  assert.equal(markdown, orders.replaceAll('cart', 'basket'))
})

test('editing one body retains the original list prefixes and all other source', () => {
  const doc = documentOf()
  const body = doc.blocks[0].body.replace('api --> bank', 'api --> bank\nbank --> audit')
  const markdown = value(editBlock(orders, doc, 0, body))
  assert.equal(markdown, orders.replace('api --> bank', 'api --> bank\r\n>   bank --> audit'))
  const [outer, inner] = value(compileDocument(markdown, { strict: true })).roots[0].views
  assert.deepEqual(outer.nodes.map((n) => n.id), ['cart', 'pay', 'api'])
  assert.deepEqual(inner.nodes.map((n) => n.id), ['cart', 'api', 'bank', 'audit'])
})

const processor = () => unified().use(remarkParse).use(remarkRelay).use(remarkRehype).use(stringify)

test('remark replaces one fence holding three embeds once and keeps the surrounding prose', async () => {
  const markdown = `Before

~~~mermaid
flowchart LR
mermaid desk {
flowchart LR
register
}
mermaid stock {
flowchart LR
shelf
}
mermaid orders {
sequenceDiagram
a->>b: Buy
}
desk --> stock --> orders
%%@relay 1
%%@view shop "Shop"
~~~

After`
  const html = String(await processor().process(markdown))
  assert.match(html, /^<p>Before<\/p>[\s\S]*<p>After<\/p>\s*$/)
  assert.equal(html.match(/<section\b/g)?.length, 1)
  assert.equal(html.match(/<figure\b/g)?.length, 4)
  assert.equal(html.match(/data-relay-index/g)?.length, 1)
  assert.doesNotMatch(html, /<pre\b|mermaid desk/)
})

const broken = `Orders

~~~mermaid
flowchart LR
mermaid pay["Payments"] {
flowchart LR
end
}
mermaid stock["Stock"] {
flowchart LR
shelf --> bin
}
pay --> stock
%%@relay 1
%%@view shop "Shop"
~~~`

function checkFinding(diagnostics) {
  const start = broken.indexOf('end')
  assert.deepEqual(diagnostics.map((d) => [d.code, d.block, d.stage, d.range]), [
    ['E_SYNTAX', 1, 'graph', { start, end: start + 3, line: 7, column: 1, endColumn: 4 }],
  ])
}

test('Read shows the failed body at its line beside the root and the working destination', async () => {
  const { html, roots, diagnostics } = value(await renderMarkdown(broken))
  checkFinding(diagnostics)
  assert.deepEqual(roots[0].views.map((v) => v.scene.path), ['shop', 'shop.stock'])
  assert.deepEqual(roots[0].views[0].scene.nodes.map((n) => [n.id, n.inside]), [
    ['pay', null],
    ['stock', { type: 'flowchart', count: 2 }],
  ])
  assert.equal(html.match(/<figure\b/g)?.length, 2)
  assert.match(html, /Line 7\b/)
})

test('remark fails the build at the same body token and leaves the file intact', async () => {
  const file = new VFile({ path: 'orders.md', value: broken })
  await assert.rejects(processor().process(file), { ruleId: 'E_SYNTAX', line: 7, column: 1, fatal: true })
  checkFinding(file.data.relay.diagnostics)
  assert.equal(String(file), broken)
})

test('Read updates an unchanged embed’s address when a new diagram is pasted above it', async (t) => {
  const server = webServer()
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve))
  t.after(() => server.close())
  const browser = await chromium.launch()
  t.after(() => browser.close())
  const page = await browser.newPage({ reducedMotion: 'reduce' })
  page.setDefaultTimeout(5000)
  const url = 'http://127.0.0.1:' + server.address().port + '/relay/reader-test.html'
  await page.route(url, (route) => route.fulfill({ contentType: 'text/html', body: '<main></main>' }))
  await page.goto(url)
  const bundle = await build({
    entryPoints: ['dist/reader/index.js'],
    bundle: true,
    write: false,
    format: 'iife',
    globalName: 'Relay',
  })
  await page.addScriptTag({ content: bundle.outputFiles[0].text })
  await page.addStyleTag({ url: './reader.css' })
  await page.evaluate(() => {
    window.reader = Relay.mountReader(document.querySelector('main'), {
      worker: () => new Worker('./worker.js', { type: 'module' }),
    }).value
  })
  const update = (markdown, options) =>
    page.evaluate(async ([text, opts]) => {
      const result = await reader.update(text, opts)
      if (!result.ok) throw new Error(JSON.stringify(result.diagnostics))
      return result.value.roots.map((r) => r.path)
    }, [markdown, options])
  const paths = () =>
    page.locator('[data-relay-active]').evaluateAll((els) => els.map((e) => e.dataset.relayPath))
  const open = (name) => page.getByRole('button', { name: 'Explore ' + name, exact: true }).first().click()
  const second = '~~~mermaid\nflowchart LR\nmermaid pay["Payments"] {\nflowchart LR\ncard\n}\n~~~'
  const first = '~~~mermaid\nflowchart LR\nmermaid stock["Stock"] {\nflowchart LR\nbin\n}\n~~~'
  const both = first + '\n\n' + second
  assert.deepEqual(await update(second), ['diagram'])
  assert.deepEqual(await paths(), ['diagram'])
  assert.deepEqual(await update(both), ['diagram', 'diagram-2'])
  assert.deepEqual(await paths(), ['diagram', 'diagram-2'])
  await open('Payments')
  await open('Stock')
  assert.deepEqual(await paths(), ['diagram.stock', 'diagram-2.pay'])
  await update(both, { path: 'diagram-2' })
  assert.deepEqual(await paths(), ['diagram.stock', 'diagram-2'])
  await update(both, { path: 'diagram-2.pay' })
  assert.deepEqual(await paths(), ['diagram.stock', 'diagram-2.pay'])
  assert.equal(await page.evaluate(() => reader.current(1).path), 'diagram-2.pay')
  // Each drawing keeps the view a reader opened, even when it moves and gets another address.
  assert.equal(await page.evaluate(() => reader.current().path), 'diagram.stock')
  await update(second + '\n\n' + first)
  assert.deepEqual(await paths(), ['diagram.pay', 'diagram-2.stock'])
  assert.equal(await page.evaluate(() => reader.current().path), 'diagram-2.stock')
})
