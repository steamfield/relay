/** Playground navigation, startup and shared addresses. */
import { after, before, test } from 'node:test'
import assert from 'node:assert/strict'
import { destinationOf, encodeLink } from '@steamfield/relay/link'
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
async function shell(t, width = 1280, fragment = '') {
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
  await page.goto(url + fragment)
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

test('the menu of examples opens in Relay’s own style and works from the keyboard like a native list', async (t) => {
  const { page } = await shell(t)
  const button = page.getByRole('button', { name: 'Examples', exact: true })
  const menu = page.getByRole('menu', { name: 'Examples' })
  const item = (name) => menu.getByRole('menuitem', { name, exact: true })
  const focused = () => page.evaluate(() => document.activeElement.textContent)
  const press = async (key) => {
    await page.keyboard.press(key)
    return focused()
  }
  assert.equal(await page.locator('.shell select').count(), 0)
  await button.focus()
  await page.keyboard.press('ArrowDown')
  await item('Shop').waitFor()
  assert.equal(await focused(), 'Shop')
  assert.equal(await press('ArrowDown'), 'Platform')
  assert.equal(await press('End'), 'A diagram inside a part')
  assert.equal(await press('ArrowDown'), 'Shop')
  assert.equal(await press('ArrowUp'), 'A diagram inside a part')
  assert.equal(await press('Home'), 'Shop')
  assert.equal(await press('s'), 'Sequence')
  assert.equal(await press('s'), 'State diagram An order from start to finish')

  await page.keyboard.press('Escape')
  await menu.waitFor({ state: 'hidden' })
  assert.equal(await button.evaluate((element) => element === document.activeElement), true)

  // The letters typed before it closed don't count any more.
  await button.press('Enter')
  await page.keyboard.type('pie')
  assert.equal(await focused(), 'Pie chart Why customers called')
  await page.keyboard.press('Enter')
  await menu.waitFor({ state: 'hidden' })
  await page.waitForFunction(() => document.querySelector('[data-pg=input]').value.includes('pie'))
})

for (const size of [{ width: 320, height: 568 }, { width: 1280, height: 600 }])
  test(`the menu of examples stays inside a ${size.width} by ${size.height} window`, async (t) => {
    const { page } = await shell(t)
    await page.setViewportSize(size)
    await page.getByRole('button', { name: 'Examples', exact: true }).click()
    const menu = page.getByRole('menu', { name: 'Examples' })
    await menu.getByRole('menuitem', { name: 'Shop', exact: true }).and(page.locator(':focus')).waitFor()
    const { x, y, width, height } = await menu.boundingBox()
    assert.ok(x >= 0 && x + width <= size.width, `from ${x} to ${x + width} px across`)
    assert.ok(y >= 0 && y + height <= size.height, `from ${y} to ${y + height} px down`)
    await menu.getByRole('menuitem', { name: 'A diagram inside a part' }).click()
    await menu.waitFor({ state: 'hidden' })
  })

test('the open menu of examples stays in a window that gets narrow', async (t) => {
  const { page } = await shell(t)
  await page.setViewportSize({ width: 1280, height: 700 })
  await page.getByRole('button', { name: 'Examples', exact: true }).click()
  const menu = page.getByRole('menu', { name: 'Examples' })
  await menu.waitFor()
  await page.setViewportSize({ width: 320, height: 700 })
  await page.waitForFunction(() => {
    const { left, right } = document.querySelector('#examples-menu').getBoundingClientRect()
    return left >= 0 && right <= innerWidth
  })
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

const order = [
  '```mermaid', 'flowchart LR', 'cart --> pay', '%%@relay 1', '%%@view "shop.v2" "Shop"',
  '%%@step order "Take the order"', '%%@send cart -> pay', '%%@step paid "Payment received"',
  '%%@send pay -> cart', '```', '',
].join('\n')
const pair = '```mermaid\nflowchart LR\na --> b\n```\n\n---\n\n' + order

for (const [query, missing] of [
  ['fence=3', '3'],
  ['fence=2&step=absent', 'absent'],
  ['fence=2&view=missing', 'missing'],
]) {
  test(`a link with ${query} names the missing destination and opens the first diagram`, async (t) => {
    const fragment = '#' + (await encodeLink(pair)).value + '?' + query
    const { page } = await shell(t, 1280, fragment)
    assert.equal(await page.getByLabel('Diagram source').inputValue(), pair)
    assert.match(await page.locator('[data-pg=still]').innerText(), /^diagram · Static · /)
    assert.ok((await page.locator('[data-pg=notice]:visible').innerText()).includes(missing))
    assert.equal(new URL(page.url()).hash, fragment)
  })
}

test('an empty step leaves the linked view open at its poster', async (t) => {
  const fragment = '#' + (await encodeLink(pair, { view: '"shop.v2"' })).value + '&step='
  const { page } = await shell(t, 1280, fragment)
  assert.match(await page.locator('[data-pg=still]').innerText(), /^"shop\.v2" · .* \(poster\) · /)
  assert.equal(await page.locator('[data-pg=notice]').isVisible(), false)
})

test('the copied step survives mode, theme and color changes and a return from editing', async (t) => {
  const fragment = '#' + (await encodeLink(pair, { fence: 2, step: 'order' })).value
  const { page } = await shell(t, 1280, fragment)
  await page.context().grantPermissions(['clipboard-write', 'clipboard-read'])
  const press = (name) => page.getByRole('button', { name, exact: true }).click()
  const ready = () => page.locator('.pg-foot [data-state=ready]').waitFor()
  await press('Paid')
  await press('Dark mode')
  await ready()
  assert.match(await page.locator('[data-pg=still]').innerText(), /^"shop\.v2" · paid · dark/)
  await press('Colors')
  await page.getByRole('combobox', { name: 'Theme' }).selectOption('Press')
  await page.locator('figure[data-print=halftone]').first().waitFor()
  await page.getByRole('textbox', { name: 'Background', exact: true }).fill('#101010')
  await press('Source')
  await ready()
  await press('Edit this view')
  await ready()
  await press('Apply')
  await ready()
  await press('Copy link')
  const notice = page.locator('[data-pg=notice]:visible')
  assert.equal(await notice.innerText(), 'Link copied. It opens on Shop at “Paid”.')
  const address = await page.evaluate(() => navigator.clipboard.readText())
  assert.deepEqual(destinationOf(new URL(address).hash), { fence: 2, view: '"shop.v2"', step: 'paid' })
  assert.equal(new URL(page.url()).hash, fragment)
})

test('choosing a step updates Copy link without changing the address of the draft', async (t) => {
  const fragment = '#' + (await encodeLink(order, { step: 'order' })).value
  const { page } = await shell(t, 1280, fragment)
  await page.context().grantPermissions(['clipboard-write', 'clipboard-read'])
  assert.match(await page.locator('[data-pg=still]').innerText(), /^"shop\.v2" · order · /)
  await page.getByRole('button', { name: 'Paid', exact: true }).click()
  await page.getByRole('button', { name: 'Copy link' }).click()
  await page.locator('[data-pg=notice]').waitFor()
  const address = await page.evaluate(() => navigator.clipboard.readText())
  assert.deepEqual(destinationOf(new URL(address).hash), { fence: 1, view: '"shop.v2"', step: 'paid' })
  assert.equal(new URL(page.url()).hash, fragment)
})
