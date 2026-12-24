/** Following a planned link where a site moves, scrolls or closes things of its own, and where Read builds again. */
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { build } from 'esbuild'
import { article, follow, mount, open, reader, settled, topOf } from './gantt-page.mjs'
import { five, one, shop, two } from './planned-fixtures.mjs'

const provider = 'Move to the new card provider'
const plan = one.source.replace(shop, '').replace('provider shop.payments', 'provider shop.bank')
const nested = shop + plan.replace('title Checkout rebuild', '').replace('view plan', 'view shop.orders')
const planned = (page, name = provider) =>
  page.locator('.relay-planned').getByRole('link', { name, exact: true })
const gifts = (page) => page.locator('.relay-planned-rest').getByRole('link', { name: 'Gift cards', exact: true })
const row = (page, id) => page.locator(`.relay-row[data-task="${id}"]`)
const payments = (page) => page.getByRole('button', { name: 'Explore Payments', exact: true }).click()
const focused = (link) => link.evaluate((el) => el === document.activeElement)
const middle = (link) => link.evaluate((el) => el.scrollIntoView({ block: 'center', behavior: 'instant' }))

test('Back opens the text version again for a link that was inside it', async (t) => {
  const page = await open(t, await article(five.source), { reducedMotion: 'no-preference' })
  await payments(page)
  await page.getByText('Read the walkthrough').locator('visible=true').click()
  await gifts(page).click()
  assert.ok(await focused(row(page, 'gifts')))
  await page.getByRole('button', { name: 'Back to Online shop', exact: true }).click()
  await page.goBack()
  await settled(page)
  assert.ok(await gifts(page).isVisible())
  assert.ok(await focused(gifts(page)))
})

test('Back out of a plan inside the shop is at the same height when the view zooms', async (t) => {
  const page = await open(t, await article(nested), { reducedMotion: 'no-preference' })
  await middle(planned(page))
  const top = await topOf(planned(page))
  await planned(page).click()
  await settled(page)
  assert.ok(await focused(row(page, 'provider')))
  const { y, height } = await row(page, 'provider').boundingBox()
  assert.ok(Math.abs(y + height / 2 - 400) <= 1, 'the task is in the middle')
  await page.goBack()
  await settled(page)
  assert.ok(await focused(planned(page)))
  assert.equal(await topOf(planned(page)), top)
})

test('Back brings the link into sight inside a scrolling article', async (t) => {
  const page = await open(t, await article(two.source))
  await page.addStyleTag({ content: 'main { height: 400px; overflow: auto }' })
  const visible = () => planned(page).evaluate((link) => {
    const box = link.getBoundingClientRect()
    const pane = link.closest('main').getBoundingClientRect()
    return box.top >= pane.top && box.bottom <= pane.bottom
  })
  await planned(page).click()
  assert.equal(await visible(), false)
  await page.goBack()
  assert.ok(await focused(planned(page)))
  assert.equal(await visible(), true)
})

test('Back over a router’s copy of the entry stays at the task, and the next Back is at the link', async (t) => {
  const page = await open(t, await article(two.source))
  await planned(page).click()
  await page.evaluate(() => history.pushState({ ...history.state, tab: 'detail' }, ''))
  await page.goBack()
  await settled(page)
  assert.ok(await focused(row(page, 'provider')))
  await page.goBack()
  assert.ok(await focused(planned(page)))
})

test('a planned link leaves the page’s own scroll restoration alone', async (t) => {
  const page = await open(t, await article(two.source))
  await planned(page).click()
  assert.equal(await page.evaluate(() => history.scrollRestoration), 'auto')
  await page.goBack()
  assert.equal(await page.evaluate(() => history.scrollRestoration), 'auto')
})

for (const keep of [true, false])
  test(`Back after a page swap ${keep ? 'finds the original article’s link' : 'ignores another article’s link'}`, async (t) => {
    const first = await article(two.source, { instanceId: 'first' })
    const second = await article(two.source, { instanceId: 'second' })
    const page = await open(t, first + second)
    const link = planned(page.locator('main').last())
    await middle(link)
    const top = await topOf(link)
    await link.click()
    await page.goBack()
    await page.evaluate((html) => {
      for (const article of articles) article.destroy()
      document.body.innerHTML = html
      scrollTo(0, 300)
    }, keep ? first + second : first)
    await mount(page)
    await settled(page)
    if (keep) {
      assert.ok(await focused(link))
      assert.equal(await topOf(link), top)
    } else {
      assert.equal((await reader(page)).focus, '')
      assert.equal((await reader(page)).scroll, 300)
    }
  })

test('a visit that starts at the task a planned link led to returns there, and then to the link', async (t) => {
  const page = await open(t, await article(two.source))
  await planned(page).click()
  await follow(page, 'refunds')
  await page.getByRole('button', { name: 'Return to Checkout rebuild' }).click()
  await page.waitForFunction(() => document.activeElement.matches('.relay-row[data-task=refunds]'))
  await page.goBack()
  assert.ok(await focused(planned(page)))
})

test('Back is at the same height in a browser that doesn’t scroll along when the visit’s line goes', async (t) => {
  const page = await open(t, await article(two.source))
  await page.addStyleTag({ content: '* { overflow-anchor: none }' })
  await follow(page, 'refunds')
  await middle(planned(page))
  const top = await topOf(planned(page))
  await planned(page).click()
  await page.goBack()
  assert.equal(await topOf(planned(page)), top)
})

test('Back tells the count from the link to the same task in the text version', async (t) => {
  const { page, show } = await reading(t)
  await show(five.source)
  await payments(page)
  const receipts = page.locator('.relay-planned-rest').getByRole('link', { name: 'Receipts by email' })
  const count = planned(page, '2 more in Checkout rebuild')
  for (const link of [receipts, count]) {
    await link.click()
    assert.ok(await focused(row(page, 'receipts')))
    await show(five.source.replace('Gift cards', link === count ? 'Gift vouchers' : 'Gifts'))
    await page.goBack()
    await settled(page)
    assert.ok(await focused(link))
  }
})

test('Back after the shop was unmounted leaves focus where it is', async (t) => {
  const page = await open(t, (await article(two.source)).replace('</section><p', '</section></main><main><p'))
  await planned(page).click()
  await page.evaluate(() => articles[1].destroy())
  await page.goBack()
  await settled(page)
  assert.ok(await focused(row(page, 'provider')))
})

test('a task whose own system isn’t on the page can’t have the focus, so its plan gets it', async (t) => {
  const page = await open(t, await article(two.source), { mount: false })
  // The shop's figure is alone here, so the view the task opens isn't on the page.
  await page.evaluate(() => {
    const shop = document.querySelectorAll('[data-relay-root]')[1]
    const payments = shop.querySelectorAll('figure')[1]
    shop.replaceWith(payments)
  })
  await mount(page)
  await planned(page).click()
  assert.ok(await focused(page.locator('figure[data-type=gantt] .relay-map')))
  await page.goBack()
  assert.ok(await focused(planned(page)))
})

const bundle = await build({
  stdin: { contents: "export { mountReader } from '@steamfield/relay/reader'", resolveDir: process.cwd() },
  bundle: true, minify: true, format: 'iife', globalName: 'Relay', write: false,
})

async function reading(t, options) {
  const page = await open(t, '<main></main>', { mount: false, ...options })
  await page.route('**/worker*.js', (route) =>
    route.fulfill({ path: '.qa/web' + new URL(route.request().url()).pathname }))
  await page.addStyleTag({ path: 'dist/reader/reader.css' })
  await page.addScriptTag({ content: bundle.outputFiles[0].text })
  await page.evaluate(() => {
    window.article = Relay.mountReader(document.querySelector('main'), {
      worker: () => new Worker('/worker.js', { type: 'module' }),
    }).value
  })
  const show = async (text, update) =>
    assert.equal(await page.evaluate(async ([text, update]) =>
      (await article.update(text, update)).value?.report.status, [text, update]), 'valid')
  return { page, show }
}

test('Forward finds a plan that was built again in Read', async (t) => {
  const { page, show } = await reading(t)
  await show(shop + plan)
  await planned(page).click()
  await page.goBack()
  await show(shop + plan.replace('12d', '15d'))
  await page.goForward()
  await settled(page)
  assert.ok(await focused(row(page, 'provider')))
})

test('Back finds a link that an edit moved from the text version up to the line', async (t) => {
  const { page, show } = await reading(t)
  await show(five.source)
  await payments(page)
  await gifts(page).click()
  await show(five.source.replace(':refunds,', ':done, refunds,').replace(':retry,', ':done, retry,'))
  await page.goBack()
  await settled(page)
  assert.ok(await focused(planned(page, 'Gift cards')))
})

test('a new theme in Read keeps the focus on the count and on a link in the text version', async (t) => {
  const { page, show } = await reading(t, { reducedMotion: 'no-preference' })
  await show(five.source)
  await payments(page)
  await page.getByText('Read the walkthrough').locator('visible=true').click()
  await planned(page, '2 more in Checkout rebuild').focus()
  await show(five.source, { theme: 'dark' })
  assert.ok(await focused(planned(page, '2 more in Checkout rebuild')))
  if (!await gifts(page).isVisible()) await page.getByText('Read the walkthrough').locator('visible=true').click()
  await gifts(page).focus()
  await show(five.source, { theme: 'light' })
  assert.ok(await focused(gifts(page)))
})

test('a plan that another plan changes leads to that plan, also when both have a task with one ID', async (t) => {
  const inner = nested.slice(nested.indexOf(shop) + shop.length)
  const outer = plan.replace('view plan', 'view roadmap').replace('Checkout rebuild', 'Roadmap')
    .replace('provider shop.bank', 'provider shop.orders').replace(provider, 'Agree on the plan')
  const page = await open(t, await article(shop + inner + outer))
  await page.getByRole('button', { name: 'Explore Orders', exact: true }).click()
  await planned(page, 'Agree on the plan').click()
  assert.ok(await focused(row(page.locator('[data-relay-path=roadmap]'), 'provider')))
  assert.equal(await page.locator('.relay-visit').count(), 0)
})

test('Back stays in the open view when an edit removed the link from the one before', async (t) => {
  const { page, show } = await reading(t)
  await show(shop + plan)
  await planned(page).click()
  await show(shop + plan.replace(':provider,', ':done, provider,'))
  await payments(page)
  const up = page.getByRole('button', { name: 'Back to Online shop', exact: true })
  await up.focus()
  await page.goBack()
  await settled(page)
  assert.ok(await up.isVisible())
  assert.ok(await focused(up))
})

test('an edit that moves the focused task into the closed text version leaves the story playing', async (t) => {
  const { page, show } = await reading(t, { reducedMotion: 'no-preference' })
  await show(five.source)
  await payments(page)
  await page.getByRole('button', { name: 'Play from start', exact: true }).click()
  await planned(page, 'Refunds in one click').focus()
  await show(five.source.replace('2027-02-01', '2027-04-01'))
  assert.equal(await planned(page, 'Refunds in one click').count(), 0)
  assert.ok(await page.getByRole('button', { name: 'Pause', exact: true }).isVisible())
  assert.ok(await focused(page.getByText('Read the walkthrough').locator('visible=true')))
})

test('a link to a plan that can’t be read is the browser’s own', async (t) => {
  const page = await open(t, await article(two.source), { mount: false })
  await page.locator('[data-relay-plan]').first().evaluate((data) => { data.textContent = '{}' })
  await mount(page)
  await planned(page).press('Enter')
  assert.match(page.url(), /#doc-/)
  assert.equal(await page.evaluate(() => history.state), null)
})
