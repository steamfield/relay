/** Returning through a site's own history and scrolling inside a pane. */
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { document as read } from './fixtures.mjs'
import { article, follow, mount, open, reader } from './gantt-page.mjs'

const html = await article(read('Examples/plan'))
const restoration = (page) => page.evaluate(() => history.scrollRestoration)

async function onPageHide(page) {
  await page.evaluate(() => {
    addEventListener('pagehide', () => { sessionStorage.scroll = history.scrollRestoration })
  })
  await page.reload()
  return page.evaluate(() => sessionStorage.scroll)
}

async function pressReturn(page) {
  await page.getByRole('button', { name: 'Return to Checkout rebuild' }).click()
  await page.waitForFunction(() => document.activeElement.getAttribute('data-task') === 'provider')
}

test('the plan and the shop keep their own scroll until pagehide gives the site control', async (t) => {
  const page = await open(t, html)
  assert.equal(await restoration(page), 'auto')
  await follow(page, 'provider')
  assert.equal(await restoration(page), 'manual')
  await pressReturn(page)
  assert.equal(await restoration(page), 'manual')
  assert.equal(await onPageHide(page), 'auto')
})

test('pagehide keeps a site’s own manual scrolling after two jumps', async (t) => {
  const page = await open(t, html)
  await page.evaluate(() => { history.scrollRestoration = 'manual' })
  await follow(page, 'provider')
  await follow(page, 'retries')
  assert.equal(await onPageHide(page), 'manual')
})

test('turning history off leaves automatic scrolling alone', async (t) => {
  const page = await open(t, html.replace('<main>', '<main data-relay-history="off">'))
  await follow(page, 'provider')
  assert.equal(await restoration(page), 'auto')
})

test('Return brings the task back into sight inside a scrolling article', async (t) => {
  const page = await open(t, html)
  await page.addStyleTag({ content: 'main { height: 400px; overflow: auto }' })
  const visible = () => page.getByRole('link', { name: /^Move to the new card provider,/ }).evaluate((row) => {
    const box = row.getBoundingClientRect()
    const pane = row.closest('main').getBoundingClientRect()
    return box.top >= pane.top && box.bottom <= pane.bottom
  })
  await follow(page, 'provider')
  assert.equal(await visible(), false)
  await pressReturn(page)
  assert.equal(await visible(), true)
})

test('Return after Forward goes back over the jump and leaves it ahead again', async (t) => {
  const page = await open(t, html)
  await follow(page, 'provider')
  await pressReturn(page)
  const plan = (await reader(page)).state
  await page.goForward()
  await pressReturn(page)
  assert.deepEqual((await reader(page)).state, plan)
})

test('Return leaves a router’s copy of the visit and stops on the original entry', async (t) => {
  const page = await open(t, html)
  await follow(page, 'provider')
  const visit = (await reader(page)).state
  await page.evaluate(() => history.pushState({ ...history.state, tab: 'detail' }, ''))
  await pressReturn(page)
  assert.deepEqual((await reader(page)).state, visit)
})

test('destroying the shop while its plan is hidden gives scrolling back to the site', async (t) => {
  const [plan, shop] = read('Examples/plan').match(/^```mermaid\n[\s\S]*?^```$/gm)
  const inside = [
    shop.replace('checkout[Checkout]', 'work[Planned work]'),
    plan.replace('%%@view plan', '%%@view shop.work'),
  ]
  const page = await open(t, await article(inside.join('\n')))
  await page.getByRole('button', { name: 'Explore Planned work' }).click()
  await follow(page, 'provider')
  assert.equal(await restoration(page), 'manual')
  await page.evaluate(() => articles[0].destroy())
  assert.equal(await restoration(page), 'auto')
})

test('Back after just the shop was unmounted leaves focus off the old task', async (t) => {
  const page = await open(t, html.replace('</section><p', '</section></main><main><p'))
  await follow(page, 'provider')
  await page.evaluate(() => articles[1].destroy())
  await page.goBack()
  assert.equal((await reader(page)).focus, '')
})

test('Back past a new jump ignores an old visit with the same number before a reload', async (t) => {
  const page = await open(t, html)
  await follow(page, 'retries')
  await follow(page, 'provider')
  await page.reload()
  await mount(page)
  await follow(page, 'provider')
  await pressReturn(page)
  await page.goBack()
  assert.equal(await page.getByRole('button', { name: 'Return to Checkout rebuild' }).count(), 0)
})
