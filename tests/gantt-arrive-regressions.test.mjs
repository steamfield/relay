/** Arriving from a plan where the page, the drawing or the reader gets in the way. */
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { bodies, document as read } from './fixtures.mjs'
import { article, follow, inSight, mount, open, reader, settled, system, task } from './gantt-page.mjs'

const fence = (...lines) => ['~~~mermaid', ...lines, '~~~', ''].join('\n')
const example = read('Examples/plan')
const short = await article(example)
const long = read('Examples/plan-long')

const button = (root, name) => root.getByRole('button', { name, exact: true })
const line = (page) => page.locator('.relay-visit')
const text = (page, id) => page.locator(`figcaption a[data-task="${id}"]`)
const phone = { column: 328, reducedMotion: 'no-preference' }

/** An untitled plan with one task, which changes one thing. */
const edits = (path) =>
  fence('gantt', '%%@relay 1', '%%@view plan', `%%@changes edit ${path}`, 'Edit :edit, 2027-01-04, 1d')

/** A shop with one way in, whose Payments has a story too tall for a phone. */
const nested = fence('gantt', 'title Safer payments', '%%@relay 1', '%%@view plan',
  '%%@changes books shop.payments.ledger', 'Keep a ledger :books, 2027-01-04, 1d') +
  fence('flowchart TB', 'shopper[Shopper] --> payments[Payments]', '%%@relay 1', '%%@view shop "Shop"') +
  fence('flowchart LR', 'ask[Ask] --> check[Check]', 'check --> charge[Charge]', 'charge --> bank[Bank]',
    'bank --> ledger[Ledger]', 'ledger --> receipt[Receipt]', '%%@relay 1', '%%@view shop.payments',
    '%%@step one "Someone asks"', '%%@send ask -> check "Order"',
    '%%@step two "The card is charged"', '%%@send check -> charge "Order"')

test('the zoom into a story on a phone ends on its whole map', async (t) => {
  const page = await open(t, await article(nested), { ...phone, height: 1600 })
  // Following the text version leaves the shop in sight, so there is a part to zoom into.
  const during = await text(page, 'books').evaluate((link) => {
    link.click()
    const scope = [...document.querySelectorAll('.relay-scope')].find((el) => el.getClientRects().length)
    return { zooming: !!document.querySelector('.relay-camera'), whole: scope.getAttribute('aria-pressed') }
  })
  assert.deepEqual(during, { zooming: true, whole: 'true' })
  await settled(page)
  assert.deepEqual((await reader(page)).views, ['plan', 'shop.payments'])
  assert.ok(await task(page, 'ledger').isVisible())
})

test('a name brings back the whole map after the reader focused on one step', async (t) => {
  const page = await open(t, await article(long), phone)
  await follow(page, 'provider')
  await settled(page)
  await page.locator('.relay-scope:visible').click()
  assert.equal(await page.locator('.relay-scope:visible').getAttribute('aria-pressed'), 'false')
  await button(line(page), 'Card provider').click()
  await settled(page)
  assert.ok(await inSight(task(page, 'bank').locator('.face')))
})

test('the name of a group taller than the window focuses the button over its heading', async (t) => {
  const source = edits('shop.back') +
    fence('flowchart TB', 'front[Front] --> orders', 'subgraph back [Back office]',
      'orders[Orders] --> stock[Stock]', 'end', '%%@relay 1', '%%@view shop "Shop"') +
    fence('flowchart LR', 'a[A] --> b[B]', '%%@relay 1', '%%@view shop.back')
  const page = await open(t, await article(source), { height: 160 })
  await follow(page, 'edit')
  await button(line(page), 'Back office').click()
  assert.equal((await reader(page)).focus, 'Explore Back office')
  assert.ok(await inSight(page.locator(':focus')))
})

test('the name of a sequence box that only the legend can name focuses its button there', async (t) => {
  const others = Array.from({ length: 11 }, (_, i) => `participant other${i}`)
  const source = edits('shop.Bank') +
    fence('sequenceDiagram', '%%@relay 1', '%%@view shop "Shop"', 'box Bank', 'participant desk as Desk', 'end',
      ...others, 'desk->>other0: Hello', 'other0->>other10: Hello') +
    fence('flowchart LR', 'a[A] --> b[B]', '%%@relay 1', '%%@view shop.Bank')
  const page = await open(t, await article(source), { column: 328 })
  await follow(page, 'edit')
  await button(line(page), 'Bank').click()
  assert.equal((await reader(page)).focus, 'Explore Bank')
  assert.ok(await inSight(page.locator(':focus')))
})

test('taking the article down removes the rows and the line, and gives each task its link back', async (t) => {
  const mail = fence('flowchart LR', 'queue --> inbox[Inbox]', '%%@relay 1', '%%@view mail "Mail"')
  const page = await open(t, await article(example.replace('retries shop.payments', 'retries mail.inbox') + mail), {
    mount: false,
  })
  const address = await text(page, 'retries').getAttribute('href')
  await system(page, 'Mail').evaluate((root) => root.remove())
  await mount(page)
  assert.equal(await text(page, 'retries').getAttribute('href'), null)
  await follow(page, 'provider')
  assert.equal(await line(page).count(), 1)
  assert.equal(await page.locator('.relay-row').count(), 2)
  await page.evaluate(() => articles[0].destroy())
  await page.waitForFunction(() => !document.querySelector('.relay-visit'))
  assert.equal(await page.locator('.relay-row').count(), 0)
  assert.equal(await text(page, 'retries').getAttribute('href'), address)
  assert.match(await task(page, 'retries').locator('.relay-changes').textContent(), /→$/)
})

test('taking the article down keeps an address a link got from the page since', async (t) => {
  const page = await open(t, short, { mount: false })
  await system(page, 'Online shop').evaluate((root) => root.remove())
  await mount(page)
  await text(page, 'provider').evaluate((link) => link.setAttribute('href', '#elsewhere'))
  await page.evaluate(() => articles[0].destroy())
  assert.equal(await text(page, 'provider').getAttribute('href'), '#elsewhere')
})

test('a plan mounted before it is on the page keeps its links and gets its rows there', async (t) => {
  const page = await open(t, short, { mount: false })
  await page.evaluate(() => {
    window.host = document.querySelector('main')
    window.host.remove()
  })
  await page.evaluate(async () => {
    await relay.loadPlayers(host)
    const mounted = relay.mountArticle(host)
    if (!mounted.ok) throw new Error(JSON.stringify(mounted.diagnostics))
    document.body.append(host)
  })
  const row = page.getByRole('link', { name: 'Retry failed charges, changes Payments', exact: true })
  await row.waitFor()
  await row.press('Enter')
  assert.ok(await button(line(page), 'Payments').isVisible())
})

test('looking at a plan again inside the shop, and leaving it, keeps the line', async (t) => {
  const [plan, shop] = bodies('Examples/plan')
  const page = await open(t, await article(fence(shop) + fence(plan.replace('@view plan', '@view shop.checkout'))))
  await button(page, 'Explore Checkout').click()
  await follow(page, 'provider')
  await button(page, 'Explore Checkout').click()
  assert.deepEqual((await reader(page)).views, ['shop.checkout'])
  await button(page, 'Back to Online shop').click()
  assert.deepEqual((await reader(page)).views, ['shop'])
  assert.ok(await button(line(page), 'Payments').isVisible())
})

test('closing a section moves the rows below it when the map keeps its height', async (t) => {
  const page = await open(t, await article(long), { column: 288 })
  const map = system(page, 'A new shop').locator('.relay-map')
  const height = () => map.evaluate((el) => el.offsetHeight)
  const row = (name) => map.getByRole('link', { name })
  const before = await height()
  assert.ok(await row(/^Move to the new card provider,/).isVisible())
  await map.locator('details').filter({ has: page.locator('[data-node="provider"]') }).locator('summary').click()
  await row(/^Move to the new card provider,/).waitFor({ state: 'hidden' })
  assert.equal(await height(), before)
  const [ring, over] = await Promise.all([task(page, 'carts').locator('.relay-ring'), row(/^Save carts for later,/)]
    .map((found) => found.evaluate((el) => Math.round(el.getBoundingClientRect().top))))
  assert.equal(over, ring)
})

test('closing a section moves the way into a task below it when the map keeps its height', async (t) => {
  const inside = fence('flowchart LR', 'a[A] --> b[B]', '%%@relay 1', '%%@view plan.dates')
  const page = await open(t, await article(long.replace(/^```mermaid\ngantt[^]*?^```\n/m, (plan) => plan + '\n' + inside)), { column: 288 })
  const map = system(page, 'A new shop').locator('.relay-map:visible')
  const explore = button(map, 'Explore Show delivery dates')
  assert.ok(await explore.isVisible())
  const before = await map.evaluate((el) => el.offsetHeight)
  await map.locator('details').filter({ has: page.locator('[data-node="provider"]') }).locator('summary').click()
  await settled(page)
  assert.equal(await map.evaluate((el) => el.offsetHeight), before)
  const [face, over] = await Promise.all([task(page, 'dates').locator('.face'), explore]
    .map((found) => found.evaluate((el) => {
      const { top, bottom } = el.getBoundingClientRect()
      return Math.round((top + bottom) / 2)
    })))
  assert.equal(over, face)
})

test('Back and Forward leave another article’s copy of the plan alone after its own is removed', async (t) => {
  const page = await open(t, short + await article(example, { instanceId: 'second' }))
  await follow(page.locator('main').nth(1), 'provider')
  await page.evaluate(() => {
    articles[1].destroy()
    document.querySelectorAll('main')[1].remove()
  })
  await page.goBack()
  assert.equal((await reader(page)).focus, '')
  await page.goForward()
  assert.equal(await line(page).count(), 0)
})

test('an article that is taken down and mounted again at once has no visit, and can start one', async (t) => {
  const page = await open(t, short)
  await follow(page, 'provider')
  await page.evaluate(() => {
    articles[0].destroy()
    articles[0] = relay.mountArticle(document.querySelector('main')).value
  })
  await page.waitForFunction(() => !document.querySelector('.relay-visit, .relay-tag'))
  await follow(page, 'provider')
  await button(line(page), 'Return to Checkout rebuild').click()
  await page.waitForFunction(() => document.activeElement.dataset.task === 'provider')
})

const unbroken = 'UpdateTheLegacyPaymentProviderIntegrationServiceOnProduction'
for (const [what, column, from] of [
  ['a task on a phone', 288, 'Move to the new card provider'],
  ['a plan on a phone', 288, 'title Checkout rebuild'],
  ['a plan just wide enough for one row', 641, 'title Checkout rebuild'],
])
  test(`a name without spaces wraps inside the line, for ${what}`, async (t) => {
    const name = from.startsWith('title') ? 'title ' + unbroken + 'Early' : unbroken
    const page = await open(t, await article(example.replace(from, name)), { column })
    await follow(page, 'provider')
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth), 0)
    const outside = await line(page).evaluate((el) => {
      const box = el.getBoundingClientRect()
      const words = document.createRange()
      words.selectNodeContents(el)
      return [...words.getClientRects()].filter((rect) => rect.left < box.left || rect.right > box.right).length
    })
    assert.equal(outside, 0)
  })

test('a plan mounted without its explorer leaves a task to the browser as a plain link', async (t) => {
  const page = await open(t, short, { mount: false })
  await page.evaluate(async () => {
    await relay.loadPlayers(document.body)
    const [plan, shop] = document.querySelectorAll('[data-relay-root]')
    for (const mounted of [relay.mount(plan.querySelector('figure')), relay.mountExplorer(shop)])
      if (!mounted.ok) throw new Error(JSON.stringify(mounted.diagnostics))
  })
  const address = await text(page, 'provider').getAttribute('href')
  await follow(page, 'provider')
  const { hash, state } = await reader(page)
  assert.deepEqual({ hash, state }, { hash: address, state: null })
  assert.equal(await page.locator('.relay-visit, .relay-tag').count(), 0)
})
