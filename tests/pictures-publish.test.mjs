/** A failure stays with its pie. The other views and every host keep working. */
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { after, before, test } from 'node:test'
import { pie } from '@mermaid-js/diagram-pie'
import { chromium } from 'playwright-core'
import { decodeIndex } from 'relay-diagrams/payload'
import { prepareDocument } from 'relay-diagrams/publish'
import { renderMarkdown } from 'relay-diagrams/reader'
import { webServer } from '../scripts/web/server.mjs'
import { openExtension, openPage, openWeb } from './candidate/hosts.mjs'
import { documentedPolicy } from './candidate/serve.mjs'
import { bodies, value } from './fixtures.mjs'
import { pieSource } from './pictures-fixtures.mjs'

const fence = (source) => '```mermaid\n' + source.trimEnd() + '\n```\n'
const chart = fence(pieSource)
const [shop, calls] = bodies('tests/fixtures/pie-inside')
const mail = fence('flowchart LR\nqueue --> sender\n%%@relay 1\n%%@view mail "Mail"')
const broken = new Error('The pie plugin failed')
const layout = pie.layout

// Mermaid snapshots the plugin when it registers it. Pick the failing charts by their slice names.
before(() => {
  pie.layout = function (model, context) {
    const first = model.sections[0]?.label
    if (first === 'Broken' || (first === 'Phone' && context.config.pie.legendPosition === 'bottom'))
      throw broken
    return layout.call(this, model, context)
  }
})
after(() => { pie.layout = layout })

test('a plugin error points at the pie and removes just its opener from the published shop', async () => {
  const markdown = fence(shop) + fence(calls.replace('Late parcel', 'Broken')) + mail
  const { roots, diagnostics } = value(await prepareDocument(markdown))
  assert.deepEqual(diagnostics.map(({ block, code, stage, severity, message, repair }) =>
    [block, code, stage, severity, message, repair]), [[
    2, 'E_LAYOUT', 'layout', 'error', 'Relay couldn’t draw this pie chart.', 'Check it in Mermaid, or report this.',
  ]])
  const [{ cause }] = diagnostics
  assert.ok(cause === broken || cause?.cause === broken, 'the plugin error was lost')
  assert.deepEqual(roots.map(({ views }) => views.map(({ scene }) => scene.path)), [['shop'], ['mail']])
  const { views } = value(decodeIndex(/data-relay-index>([^<]+)/.exec(roots[0].html)[1]))
  assert.deepEqual(views.map(({ path }) => path), ['shop'])
  assert.equal(views[0].nodes.find(({ id }) => id === 'support').inside, null)
  assert.doesNotMatch(roots[0].html, /Explore Support/)
})

test('if the phone layout fails the wide pie scrolls at its full width', async (t) => {
  const { roots, diagnostics } = value(await prepareDocument(chart.replace('Late parcel', 'Phone')))
  assert.deepEqual(diagnostics, [])
  const { wide, compact } = roots[0].views[0].scene.layouts
  assert.ok(compact.width > 328)
  assert.deepEqual(compact.picture, wide.picture)
  const page = await openPage(t, session, { viewport: { width: 360, height: 800 } })
  await page.setContent('<style>body{margin:16px}</style>' + roots[0].html)
  await page.addStyleTag({ path: '.qa/web/reader.css' })
  const map = page.locator('.relay-map')
  assert.ok(await map.evaluate((element) => {
    element.scrollLeft = 100
    return element.scrollLeft > 0
  }))
})

const server = webServer()
const session = {}
before(async () => {
  await new Promise((done) => server.listen(0, '127.0.0.1', done))
  session.url = 'http://127.0.0.1:' + server.address().port + '/relay/'
  session.browser = await chromium.launch()
})
after(async () => {
  server.close()
  await session.browser?.close()
})

/** Record even messages from the worker or from the first load of the panel. */
async function quiet(t) {
  const context = await session.browser.newContext({ viewport: { width: 1280, height: 900 } })
  const messages = []
  context.on('console', (message) => messages.push(message.text()))
  t.after(async () => {
    await context.close()
    assert.deepEqual(messages, [])
  })
  return { ...session, browser: context }
}

async function visiblePie(article) {
  const drawing = article.locator('figure[data-type="picture"] svg:visible').first()
  assert.ok(await drawing.isVisible(), await article.innerText())
  assert.ok(await drawing.getByText('Late parcel [42]', { exact: true }).isVisible())
  assert.ok(await drawing.getByText('42%', { exact: true }).isVisible())
}

test('the module worker requests Mermaid once, only after a pie, and writes the same bytes as Node', async (t) => {
  const page = await openPage(t, await quiet(t))
  const requests = []
  page.on('request', (request) => {
    if (/\/worker-mermaid-[^/]+\.js$/.test(request.url())) requests.push(request.url())
  })
  await page.route(session.url + 'article', (route) => route.fulfill({
    headers: { 'Content-Security-Policy': documentedPolicy.replace("img-src 'self' data:", "img-src 'none'") },
    contentType: 'text/html',
    body: '<!doctype html><link rel="stylesheet" href="./reader.css"><main></main>',
  }))
  await page.goto(session.url + 'article')
  const render = (markdown) => page.evaluate(async (markdown) => {
    const worker = window.worker ??= new Worker('./worker.js', { type: 'module' })
    const answer = await new Promise((resolve, reject) => {
      worker.onmessage = ({ data }) => resolve(data.result)
      worker.onerror = (error) => reject(new Error(error.message))
      worker.postMessage({ operation: 1, markdown, options: { warnings: [], instanceId: 'article' } })
    })
    if (!answer.ok) throw new Error(JSON.stringify(answer.diagnostics))
    document.querySelector('main').innerHTML = answer.value.html
    return { html: answer.value.html, diagnostics: answer.value.report.diagnostics }
  }, markdown)
  assert.deepEqual((await render(mail)).diagnostics, [])
  await page.evaluate(() => new Promise((resolve) => requestIdleCallback(() => resolve())))
  assert.deepEqual(requests, [])
  const first = await render(chart)
  assert.deepEqual(first.diagnostics, [])
  assert.equal(first.html, value(await renderMarkdown(chart, { instanceId: 'article' })).html)
  await visiblePie(page.locator('main'))
  assert.equal((await render(chart)).html, first.html)
  assert.equal(requests.length, 1)
})

test('Read draws the pie from a Markdown file', async (t) => {
  const { read } = await openWeb(t, await quiet(t))
  await read.open(chart)
  await visiblePie(read.article)
})

test('Playground draws a bare pie', async (t) => {
  const { page, playground } = await openWeb(t, await quiet(t))
  await page.getByRole('link', { name: 'Playground' }).click()
  await playground.settled('ready')
  await playground.get('input').fill(pieSource.split('%%@')[0])
  await page.locator('[data-pg=status]:is([data-state=ready],[data-state=error])').waitFor({ state: 'attached' })
  await visiblePie(playground.article)
})

test('the VS Code panel draws the pie with its own worker and policy', async (t) => {
  const directory = mkdtempSync(join(tmpdir(), 'relay-pie-'))
  t.after(() => rmSync(directory, { recursive: true, force: true }))
  const extension = join(directory, 'relay.vsix')
  execFileSync(process.execPath, ['apps/vscode/build.mjs', extension])
  const host = { ...(await quiet(t)), candidate: { extension } }
  const { article, seen } = await openExtension(t, host, chart)
  assert.deepEqual(seen.problems, [])
  await visiblePie(article)
})
