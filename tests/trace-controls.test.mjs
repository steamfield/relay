/** Tracing across input methods and the lifetime of a published drawing. */
import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { test } from 'node:test'
import { build } from 'esbuild'
import { compile, renderSvg } from '@steamfield/relay'
import { article, mount, open } from './gantt-page.mjs'
import { bodies, document, value } from './fixtures.mjs'

const source = 'tests/fixtures/complex-systems/battle'
const battle = await article(document(source))
const ready = (page) => page.getByRole('button', { name: 'Follow a connection' }).waitFor()
const group = (page, name) => page.getByRole('group', { name, exact: true })
const fence = (...lines) => ['~~~mermaid', ...lines, '~~~', ''].join('\n')
const shop = [
  fence('flowchart LR', 'a[Site] --> b[Orders] --> c[Books]', '%%@relay 1', '%%@view shop "Shop"'),
  fence('flowchart LR', 'd[Desk]', '%%@relay 1', '%%@view shop.b'),
].join('\n')

test('the exported SVG of a still flowchart has the same bytes as before tracing', async () => {
  const svg = value(renderSvg(value(await compile(bodies(source)[0]))))
  assert.equal(createHash('sha256').update(svg).digest('hex'),
    '10188e381a5e2fbd827c1890e1f5124f4bf2e7efc6a08966d899aaf37a09d5cc')
})

test('a tap selects a part and a hop brings the whole destination into the phone map', async (t) => {
  const page = await open(t, battle, { column: 328, touch: true })
  await ready(page)
  await page.locator('[data-layout]:visible [data-node=dns]').tap()
  await group(page, 'Global traffic manager').getByRole('button', { name: 'Monitoring · Drain' }).tap()
  const inside = await page.locator('[data-layout]:visible [data-node=telemetry] .face').evaluate((face) => {
    const box = face.getBoundingClientRect(), map = face.closest('.relay-map').getBoundingClientRect()
    return box.top >= map.top - 1 && box.bottom <= map.bottom + 1 &&
      box.left >= map.left - 1 && box.right <= map.right + 1
  })
  assert.ok(inside)
})

test('the map is one tab stop and arrows walk to and from a part that opens', async (t) => {
  const page = await open(t, await article(shop))
  const map = page.locator('.relay-map:visible')
  await page.locator('.relay-map[aria-keyshortcuts~=Enter]').waitFor()
  await map.press('Enter')
  await group(page, 'Site').waitFor()
  await page.keyboard.press('ArrowRight')
  assert.ok(await group(page, 'Orders').isVisible())
  await page.keyboard.press('ArrowLeft')
  assert.ok(await group(page, 'Site').isVisible())
  await page.keyboard.press('Tab')
  assert.equal(await page.locator(':focus').getAttribute('aria-label'), 'Explore Orders')
})

test('Explore opens a view without first selecting its part', async (t) => {
  const page = await open(t, await article(shop))
  await page.locator('.relay-map[aria-keyshortcuts~=Enter]').waitFor()
  await page.locator('[data-layout]:visible [data-node=a]').click()
  await group(page, 'Site').waitFor()
  await page.evaluate(() => {
    window.selections = []
    const changes = new MutationObserver((records) => {
      for (const record of records) {
        for (const node of record.addedNodes) {
          if (node instanceof Element && node.matches('[role=group]')) selections.push(node.ariaLabel)
        }
      }
    })
    changes.observe(document.querySelector('figure'), { childList: true, subtree: true })
  })
  await page.getByRole('button', { name: 'Explore Orders', exact: true }).first().click()
  assert.equal(await page.evaluate(() => articles[0].current().path), 'shop.b')
  assert.deepEqual(await page.evaluate(() => selections), [])
})

test('a missing endpoint drops only its own route', async (t) => {
  const page = await open(t, battle.replaceAll('data-to="b"', 'data-to="missing"'))
  await ready(page)
  await page.locator('[data-layout]:visible [data-node=dns]').click()
  const to = group(page, 'Global traffic manager').getByRole('list', { name: 'To' })
  assert.deepEqual(await to.getByRole('button').allTextContents(), ['Ingress East'])
})

test('a two-way link appears on both sides and selecting a group lights its members', async (t) => {
  const html = await article(fence('flowchart TB', 'subgraph team[Dispatch]', 'a --> b', 'end',
    'shop[Store] <--> team', 'c --> d --> e --> f --> g --> h --> i', '%%@relay 1'))
  const page = await open(t, html)
  await ready(page)
  await page.locator('[data-layout]:visible [data-node=shop]').click()
  const lists = group(page, 'Store').getByRole('list')
  assert.deepEqual(await lists.allTextContents(), ['Dispatch', 'Dispatch'])
  await lists.last().getByRole('button').click()
  assert.ok(await group(page, 'Dispatch').isVisible())
  assert.deepEqual(await group(page, 'Dispatch').locator('[aria-current]').allTextContents(), ['Store'])
  const lit = await page.locator('[data-layout]:visible [data-node]').evaluateAll((nodes) =>
    nodes.filter((node) => getComputedStyle(node).opacity === '1').map((node) => node.dataset.node).sort())
  assert.deepEqual(lit, ['a', 'b', 'shop'])
})

test('a mode change restores the selection and the link back in an explorer', async (t) => {
  const page = await open(t, '<main></main>', { mount: false })
  const bundle = await build({
    entryPoints: ['@steamfield/relay/reader'], bundle: true, format: 'iife', globalName: 'Relay', write: false,
  })
  await page.addScriptTag({ content: bundle.outputFiles[0].text })
  await page.evaluate(async (source) => {
    window.reader = Relay.mountReader(document.querySelector('main')).value
    await reader.update(source)
  }, shop)
  await page.locator('.relay-map[aria-keyshortcuts~=Enter]').waitFor()
  await page.locator('[data-layout]:visible [data-node=a]').click()
  await group(page, 'Site').getByRole('button', { name: 'Orders' }).click()
  await group(page, 'Orders').getByRole('button', { name: 'Books' }).focus()
  assert.ok(await page.evaluate((source) => reader.update(source, { mode: 'dark' }).then((r) => r.ok), shop))
  const back = page.locator('figure[data-mode=dark]').getByRole('group', { name: 'Orders' })
  await back.waitFor()
  assert.deepEqual(await back.locator('button[aria-current]').allTextContents(), ['Site'])
  assert.deepEqual(await back.locator('button:focus').allTextContents(), ['Books'])
})

test('only mounting the flowchart requests tracing and a failed download leaves it readable', async (t) => {
  const page = await open(t, battle, { mount: false })
  const requests = []
  const trace = /\/trace-\w+\.js$/
  page.on('request', (request) => { if (trace.test(request.url())) requests.push('trace') })
  await page.route(trace, (route) => route.abort())
  await page.evaluate(() => relay.loadPlayers(document.body))
  await page.evaluate(() => new Promise((done) => requestIdleCallback(() => done())))
  requests.push('mount')
  const failure = page.waitForEvent('requestfailed', (request) => trace.test(request.url()))
  await mount(page)
  await failure
  assert.deepEqual(requests, ['mount', 'trace'])
  await page.locator('[data-layout]:visible [data-node=dns]').click()
  assert.equal(await page.getByRole('button', { name: 'Follow a connection' }).count(), 0)
  assert.ok(await page.getByText('Regional failover', { exact: true }).first().isVisible())
})

test('destroy restores both drawings of a standalone figure and removes the controls', async (t) => {
  const page = await open(t, battle, { mount: false })
  const figure = page.locator('figure')
  await figure.evaluate((figure) => document.querySelector('main').replaceChildren(figure))
  const original = await figure.innerHTML()
  await figure.evaluate((figure) => { window.player = relay.mount(figure).value })
  await ready(page)
  await page.locator('[data-layout]:visible [data-node=dns]').click()
  await page.evaluate(() => player.destroy())
  assert.ok(await figure.innerHTML() === original)
  await figure.evaluate((figure) => { window.current = relay.mount(figure).value })
  await ready(page)
  await page.locator('[data-layout]:visible [data-node=dns]').click()
  await page.evaluate(() => player.destroy())
  assert.equal(await page.locator('[data-layout]:visible [data-node=ac]').evaluate((node) =>
    getComputedStyle(node).opacity), '0.24')
  await page.evaluate(() => current.destroy())
})
