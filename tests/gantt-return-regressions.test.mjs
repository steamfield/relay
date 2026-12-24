/** Returning through a site's own history and scrolling inside a pane. */
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { document as read } from './fixtures.mjs'
import { article, follow, mount, open, reader, settled, topOf } from './gantt-page.mjs'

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

for (const when of ['during a visit', 'after Return'])
  test(`Back over a page link restores the scroll ${when}`, async (t) => {
    const page = await open(t, html + '<a href="#far">Far</a><div id="far" style="height:100vh"></div>')
    await follow(page, 'provider')
    if (when === 'after Return') await pressReturn(page)
    await page.evaluate(() => scrollTo(0, 300))
    await settled(page)
    await page.evaluate(() => document.querySelector('[href="#far"]').click())
    await page.waitForFunction(() => scrollY > 1000)
    await page.goBack()
    await settled(page)
    assert.equal((await reader(page)).scroll, 300)
  })

test('a router restoring the visit by key after its loader finishes leaves the task in place', async (t) => {
  const page = await open(t, html, { mount: false })
  await page.evaluate(() => {
    history.scrollRestoration = 'manual'
    history.replaceState({ key: 'article' }, '')
    const saved = new Map()
    addEventListener('popstate', ({ state }) => {
      saved.set('article', scrollY)
      setTimeout(() => {
        scrollTo(0, saved.get(state.key))
        window.loaded = true
      }, 30)
    }, true)
  })
  await mount(page)
  const row = page.locator('.relay-row[data-task=provider]')
  await row.evaluate((el) => scrollBy(0, el.getBoundingClientRect().top - 130))
  await follow(page, 'provider')
  await pressReturn(page)
  await page.waitForFunction(() => window.loaded)
  await settled(page)
  assert.equal(await topOf(row), 130)
})

test('Back finds the task again after the router replaces the body', async (t) => {
  const page = await open(t, html)
  const row = page.locator('.relay-row[data-task=provider]')
  await row.evaluate((el) => scrollBy(0, el.getBoundingClientRect().top - 130))
  await follow(page, 'provider')
  await page.goBack()
  await page.evaluate((html) => {
    articles[0].destroy()
    document.body.innerHTML = html
  }, html)
  await mount(page)
  await settled(page)
  assert.equal((await reader(page)).task, 'provider')
  assert.equal(await topOf(row), 130)
})

/** Follows a task from 130 px below the top, and gives the scroll of the visit. */
async function visitFrom130(page) {
  await page.locator('.relay-row[data-task=provider]')
    .evaluate((el) => scrollBy(0, el.getBoundingClientRect().top - 130))
  await follow(page, 'provider')
  await settled(page)
  return (await reader(page)).scroll
}

for (const [what, space] of [['400 px of', '400px'], ['no', '0']])
  test(`a router that restores the visit's scroll on a page with ${what} room below leaves the task in place`, async (t) => {
    const page = await open(t, html)
    await page.addStyleTag({ content: `.room:last-child { height: ${space} !important; overflow: hidden }` })
    const visit = await visitFrom130(page)
    await page.goBack()
    await page.waitForFunction(() => document.activeElement.dataset.task === 'provider')
    await page.evaluate((visit) => scrollTo(0, visit), visit)
    await settled(page)
    assert.equal(await topOf(page.locator('.relay-row[data-task=provider]')), 130)
  })

test('Back finds the task when the router shows a loading page before the article', async (t) => {
  const page = await open(t, html)
  const visit = await visitFrom130(page)
  await page.goBack()
  await page.evaluate(async ({ html, visit }) => {
    const wait = (time) => new Promise((resolve) => setTimeout(resolve, time))
    articles[0].destroy()
    document.body.textContent = 'Loading'
    await wait(100)
    document.body.innerHTML = html
    await wait(50)
    relay.mountArticle(document.querySelector('main'))
    await wait(30)
    scrollTo(0, visit)
  }, { html, visit })
  await settled(page)
  assert.equal((await reader(page)).task, 'provider')
  assert.equal(await topOf(page.locator('.relay-row[data-task=provider]')), 130)
})

for (const event of ['pointerdown', 'touchstart', 'keydown', 'the end of the second'])
  test(`after ${event} the reader can go straight back to the scroll of the visit`, async (t) => {
    const page = await open(t, html)
    const visit = await visitFrom130(page)
    await pressReturn(page)
    if (event.startsWith('the')) await page.waitForTimeout(1100)
    else await page.evaluate((event) => document.body.dispatchEvent(new Event(event, { bubbles: true })), event)
    await page.evaluate((visit) => scrollTo(0, visit), visit)
    await settled(page)
    assert.equal((await reader(page)).scroll, visit)
  })

test('a new jump right after Return stays where it arrives', async (t) => {
  const page = await open(t, html)
  const visit = await visitFrom130(page)
  await pressReturn(page)
  await page.evaluate(() => document.querySelector('.relay-row[data-task=provider]').click())
  await page.getByRole('button', { name: 'Return to Checkout rebuild' }).waitFor()
  await settled(page)
  assert.equal((await reader(page)).scroll, visit)
})

test('Return works again after the article was taken away while it was going back', async (t) => {
  const page = await open(t, html)
  await follow(page, 'provider')
  await page.evaluate(() => {
    document.querySelector('.relay-return').click()
    articles[0].destroy()
  })
  await settled(page)
  await mount(page)
  await follow(page, 'provider')
  await pressReturn(page)
  assert.equal((await reader(page)).task, 'provider')
})

test('scrolling immediately after Return wins even without a wheel or key event', async (t) => {
  const page = await open(t, html)
  await follow(page, 'provider')
  await pressReturn(page)
  await page.evaluate(() => scrollTo(0, 300))
  await settled(page)
  assert.equal((await reader(page)).scroll, 300)
})

test('a reader can go straight back to the scroll position of the visit with the wheel', async (t) => {
  const page = await open(t, html)
  await follow(page, 'provider')
  const visit = (await reader(page)).scroll
  await pressReturn(page)
  await page.mouse.wheel(0, visit - (await reader(page)).scroll)
  await settled(page)
  assert.equal((await reader(page)).scroll, visit)
})

test('pressing Return twice together goes back only one entry', async (t) => {
  const page = await open(t, html)
  await page.evaluate(() => history.pushState({ tab: 'plan' }, ''))
  await follow(page, 'provider')
  await page.locator('.relay-return').evaluate((button) => {
    button.click()
    button.click()
  })
  await page.waitForFunction(() => !document.querySelector('.relay-return'))
  await settled(page)
  assert.equal((await reader(page)).state?.tab, 'plan')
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

test('destroying the shop while its plan is hidden stops Back from reopening it', async (t) => {
  const [plan, shop] = read('Examples/plan').match(/^```mermaid\n[\s\S]*?^```$/gm)
  const inside = [
    shop.replace('checkout[Checkout]', 'work[Planned work]'),
    plan.replace('%%@view plan', '%%@view shop.work'),
  ]
  const page = await open(t, await article(inside.join('\n')))
  await page.getByRole('button', { name: 'Explore Planned work' }).click()
  await follow(page, 'provider')
  await page.evaluate(() => articles[0].destroy())
  await page.goBack()
  assert.equal((await reader(page)).task, undefined)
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
