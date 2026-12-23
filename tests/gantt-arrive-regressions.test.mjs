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
