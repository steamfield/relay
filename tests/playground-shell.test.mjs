import { after, before, test } from 'node:test'
import assert from 'node:assert/strict'
import { chromium } from 'playwright-core'
import { webServer } from '../scripts/web/server.mjs'

const site = 'https://relay.steamfield.io/'
const server = webServer()
let browser, url, origin
before(async () => {
  await new Promise((r) => server.listen(0, '127.0.0.1', r))
  origin = 'http://127.0.0.1:' + server.address().port
  url = origin + '/relay/'
  browser = await chromium.launch()
})
after(async () => {
  server.close()
  await browser?.close()
})

/** Opens the app with the network closed: other origins are recorded, then refused, never reached. */
async function shell(t, width = 1280) {
  const page = await browser.newPage({ viewport: { width, height: 820 } })
  const errors = []
  const outside = []
  page.on('pageerror', (e) => errors.push(e.message))
  page.on('request', (request) => {
    const { protocol } = new URL(request.url())
    if (protocol !== 'data:' && protocol !== 'blob:' && !request.url().startsWith(origin)) outside.push(request.url())
  })
  await page.route((address) => !address.href.startsWith(origin), (route) =>
    route.request().isNavigationRequest()
      ? route.fulfill({ contentType: 'text/html', body: '<title>Elsewhere</title>' })
      : route.abort(),
  )
  t.after(async () => {
    await page.close()
    assert.deepEqual(errors, [])
  })
  page.setDefaultTimeout(7500)
  await page.goto(url)
  await page.locator('.pg-foot [data-state=ready]').waitFor({ state: 'attached' })
  return { page, outside }
}

test('the page is titled, described and carries an icon that stays inside the page', async (t) => {
  const { page, outside } = await shell(t)
  assert.equal(await page.title(), 'Relay Playground')
  assert.match(await page.locator('meta[name=description]').getAttribute('content'), /^Draw a system as a diagram/)
  assert.match(await page.locator('link[rel=icon]').getAttribute('href'), /^data:image\/svg\+xml,/)
  await page.getByRole('link', { name: 'Read', exact: true }).click()
  await page.waitForFunction(() => document.title === 'Relay Read')
  assert.deepEqual(outside, [])
})

test('the brand and Docs link to the site in the same tab', async (t) => {
  const { page } = await shell(t)
  assert.deepEqual(
    await page.locator('.shell a').evaluateAll((links) => links.map((a) => [a.textContent.trim() || a.ariaLabel, a.href, a.target])),
    [
      ['Relay', site, ''],
      ['Playground', url, ''],
      ['Read', url + '#read', ''],
      ['Docs', site + 'docs/', ''],
    ],
  )
  await page.getByRole('link', { name: 'Docs', exact: true }).click()
  await page.waitForURL(site + 'docs/')
  await page.goBack()
  await page.locator('.pg-foot [data-state=ready]').waitFor({ state: 'attached' })
  await page.getByRole('link', { name: 'Relay home' }).click()
  await page.waitForURL(site)
})

test('leaving through the brand with unsaved edits asks first and keeps the draft when declined', async (t) => {
  const { page } = await shell(t)
  const editor = page.getByLabel('Diagram source')
  await editor.fill('flowchart LR\na[Mine] --> b[Draft]')
  const dialogs = []
  page.on('dialog', (dialog) => {
    dialogs.push(dialog.type())
    return dialog.dismiss()
  })
  await page.getByRole('link', { name: 'Relay home' }).click()
  await page.locator('.pg-foot [data-state=ready]').waitFor({ state: 'attached' })
  assert.deepEqual(dialogs, ['beforeunload'])
  assert.equal(page.url().startsWith(url), true)
  assert.equal(await editor.inputValue(), 'flowchart LR\na[Mine] --> b[Draft]')
})

test('the header fits at 320 px and lays out on one row', async (t) => {
  const { page } = await shell(t, 320)
  const layout = await page.evaluate(() => {
    const bar = document.querySelector('.shell').getBoundingClientRect()
    const items = [...document.querySelectorAll('.shell a, .shell-tools .action')]
      .filter((el) => el.offsetParent)
      .map((el) => el.getBoundingClientRect())
    return {
      scroll: document.documentElement.scrollWidth,
      height: bar.height,
      inside: items.every((r) => r.left >= 0 && r.right <= innerWidth && r.top >= bar.top && r.bottom <= bar.bottom),
      apart: items.every((r, i) => i === 0 || items[i - 1].right <= r.left + 0.5 || items[i - 1].top !== r.top),
      count: items.length,
      oneLine: [...document.querySelectorAll('.shell nav a')].every((a) => {
        const range = document.createRange()
        range.selectNodeContents(a)
        return range.getClientRects().length === 1
      }),
    }
  })
  assert.deepEqual(layout, { scroll: 320, height: 56, inside: true, apart: true, count: 7, oneLine: true })
})

test('Playground is the page itself, and only Read adds to its address', async (t) => {
  const { page } = await shell(t)
  assert.equal(page.url(), url)
  await page.getByRole('link', { name: 'Read', exact: true }).click()
  assert.equal(page.url(), url + '#read')
  await page.getByRole('link', { name: 'Playground', exact: true }).click()
  assert.equal(page.url(), url)
  await page.locator('#playground').waitFor()
  await page.goBack()
  await page.locator('#read').waitFor()
  // Addresses from before still open it.
  await page.goto('about:blank')
  await page.goto(url + '#playground')
  await page.locator('.pg-foot [data-state=ready]').waitFor({ state: 'attached' })
  assert.equal(page.url(), url)
})

for (const { fragment, words, drawn } of [
  { fragment: '', words: 'Drawing the diagram', drawn: '#playground .relay-map svg:visible' },
  { fragment: '#read', words: 'Opening the document', drawn: '#article .relay-map svg:visible' },
])
  test(`a mark stands in for the first drawing until it is there, at "${fragment}"`, async (t) => {
    const page = await browser.newPage({ viewport: { width: 1280, height: 820 } })
    t.after(() => page.close())
    page.setDefaultTimeout(7500)
    const { promise: released, resolve: release } = Promise.withResolvers()
    await page.route('**/*.js', async (route) => {
      await released
      await route.continue()
    })
    await page.goto(url + fragment, { waitUntil: 'commit' })
    const opening = page.getByRole('status').filter({ has: page.locator('svg') })
    const mark = opening.locator('svg')
    await mark.waitFor()
    await opening.getByText('Opening Relay').waitFor()
    const { x, y } = await mark.boundingBox()
    release()
    await page.locator(drawn).first().waitFor()
    await opening.waitFor({ state: 'hidden' })
    assert.equal(await page.locator('#opening-text').textContent(), words)
    if (!fragment) {
      const pane = await page.getByRole('region', { name: 'Diagram preview' }).boundingBox()
      assert.ok(x > pane.x && y > pane.y, 'the mark stands in the preview')
    }
  })

test('the mark stays away once the first diagram was drawn', async (t) => {
  const { page } = await shell(t)
  await page.locator('#opening').waitFor({ state: 'hidden' })
  await page.getByLabel('Diagram source').fill('```mermaid\nflowchart LR\n  a -->\n```')
  await page.locator('.pg-foot [data-state=error]').waitFor()
  assert.equal(await page.locator('#opening').isVisible(), false)
})
