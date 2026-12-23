/** The page the tests of arriving and returning stand on. What it says is checked on things every page can do. */
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { document as read } from './fixtures.mjs'
import { article, follow, inSight, open, reader, returnOn, settled, system, task, topOf } from './gantt-page.mjs'

const short = await article(read('Examples/plan'))
const long = await article(read('Examples/plan-long'))

test('without scripts a task leads to the shop, and Back returns to where the reader was', async (t) => {
  const page = await open(t, short, { scripts: false, column: 328 })
  const shop = system(page, 'Online shop')
  await task(page, 'provider').scrollIntoViewIfNeeded()
  assert.equal(await inSight(shop.locator('figcaption').first()), false)
  await follow(page, 'provider', { x: 150, y: 90 })
  assert.match(new URL(page.url()).hash, /^#doc-/)
  assert.equal(await topOf(shop.locator('figure').first()), 0)
  await page.goBack()
  assert.equal(new URL(page.url()).hash, '')
  assert.equal(await inSight(task(page, 'provider')), true)
})

test('the page says what has the focus, which views are open, and how far it is scrolled', async (t) => {
  const page = await open(t, long, { reducedMotion: 'no-preference' })
  const explore = page.getByRole('button', { name: 'Explore Payments', exact: true })
  await explore.focus()
  await page.keyboard.press('Enter')
  await settled(page)
  const { focus, views, scroll, entries, state, hash } = await reader(page)
  assert.deepEqual([focus, views, entries, state, hash], ['Payments', ['plan', 'shop.payments'], 2, null, ''])
  assert.ok(scroll > 1000)
})

test('the reader has their own date, time zone, theme and touch screen', async (t) => {
  const page = await open(t, short, {
    column: 328, now: '2027-01-18T15:30:00Z', timeZone: 'Asia/Tokyo', colorScheme: 'dark', touch: true,
  })
  const day = () => page.evaluate(() => [new Date().getDate(), new Date().getHours()])
  assert.deepEqual(await day(), [19, 0])
  await returnOn(page, '2027-01-19T23:00:00Z')
  assert.deepEqual(await day(), [20, 8])
  assert.equal(await page.evaluate(() => matchMedia('(prefers-color-scheme: dark)').matches), true)
  await page.getByRole('button', { name: 'Explore Payments', exact: true }).tap()
  assert.deepEqual((await reader(page)).views, ['plan', 'shop.payments'])
})

test('a page whose file for plans is blocked says so, and stays readable', async (t) => {
  const page = await open(t, short, { missing: true, mount: false })
  const said = await page.evaluate(async () => (await relay.loadPlayers(document.body)).diagnostics?.[0].message)
  assert.equal(said, 'Could not load the code that plays a gantt diagram.')
  assert.equal(await task(page, 'provider').isVisible(), true)
})
