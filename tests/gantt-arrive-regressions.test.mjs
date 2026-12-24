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

const orders = (page) => page.locator('[data-relay-path="shop.orders"]')
/** Damages the plan's data, as a build of another version would. */
const damage = (page) => page.locator('[data-relay-plan]').evaluate((el) => {
  el.textContent = JSON.stringify({ ...JSON.parse(el.textContent), version: 2 })
})

for (const [kind, missing] of [['a blocked plan script', true], ['damaged plan data', false]])
  test(`with ${kind}, a task still opens the view inside Shop it leads to, more than once`, async (t) => {
    const page = await open(t, await article(long), { missing, mount: false })
    if (!missing) await damage(page)
    await mount(page)
    const before = await task(page, 'refunds').evaluate((el) => {
      el.scrollIntoView({ block: 'center' })
      return scrollY
    })
    const address = await text(page, 'refunds').getAttribute('href')
    for (const time of ['first', 'second']) {
      await follow(page, 'refunds')
      await orders(page).waitFor()
      const title = orders(page).getByRole('heading', { name: 'Orders' })
      assert.ok(await inSight(title), `the title of Orders is out of sight the ${time} time`)
      const { hash, views, entries } = await reader(page)
      assert.deepEqual({ hash, views, entries }, { hash: address, views: ['plan', 'shop.orders'], entries: 3 })
      if (time === 'first') await button(page, 'Back to Shop').click()
    }
    await page.goBack()
    await page.locator('[data-relay-path="shop"]').waitFor()
    await settled(page)
    const { hash, scroll } = await reader(page)
    assert.deepEqual({ hash, scroll }, { hash: '', scroll: before })
    await page.goForward()
    await orders(page).waitFor()
    assert.equal((await reader(page)).hash, address)
  })

for (const reducedMotion of ['reduce', 'no-preference'])
  test(`Back from a plain link shows the plan inside Shop where it was, with motion ${reducedMotion}`, async (t) => {
    const [plan, ...shop] = bodies('Examples/plan-long')
    const html = await article(
      shop.map((body) => fence(body)).join('') + fence(plan.replace('@view plan', '@view shop.checkout')))
    const page = await open(t, html, { missing: true, height: 500, reducedMotion })
    await button(page, 'Explore Checkout').click()
    await settled(page)
    const before = await task(page, 'refunds').evaluate((el) => {
      el.scrollIntoView({ block: 'center' })
      return Math.round(scrollY)
    })
    await follow(page, 'refunds')
    await orders(page).waitFor()
    await page.goBack()
    await page.locator('[data-relay-path="shop.checkout"]').waitFor()
    await settled(page)
    assert.equal((await reader(page)).scroll, before)
    assert.ok(await inSight(task(page, 'refunds').locator('text').first()))
  })

test('a click that the page handles leaves the open view alone', async (t) => {
  const page = await open(t, await article(long), { missing: true })
  await follow(page, 'refunds')
  await orders(page).waitFor()
  await button(page, 'Back to Shop').click()
  await page.evaluate(() => addEventListener('click', (event) => event.preventDefault()))
  await follow(page, 'refunds')
  await settled(page)
  assert.deepEqual((await reader(page)).views, ['plan', 'shop'])
})

for (const connected of [true, false])
  test(`a plan too wide for the page starts at its left edge, ${connected ? 'connected' : 'on its own'}`, async (t) => {
    const name = 'Phase for comprehensive payment verification and transaction reconciliation'
    const html = await article(long.replace('section Payments', 'section ' + name))
    const page = await open(t, html, { column: 328, mount: false })
    await page.evaluate(async (connected) => {
      await relay.loadPlayers(document.body)
      const root = document.querySelector('[data-relay-root]')
      const figure = root.querySelector('figure')
      if (!connected) root.replaceWith(figure)
      const mounted = connected ? relay.mountExplorer(root) : relay.mount(figure)
      if (!mounted.ok) throw new Error(JSON.stringify(mounted.diagnostics))
    }, connected)
    await settled(page)
    const map = page.locator('figure[data-type=gantt] .relay-map')
    assert.deepEqual(await map.evaluate((el) => [el.scrollWidth > el.clientWidth, el.scrollLeft]), [true, 0])
  })
