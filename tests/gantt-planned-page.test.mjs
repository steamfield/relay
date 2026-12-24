/** From the line under a system to the task, through browser history and edits in Read. */
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { build } from 'esbuild'
import { document as read } from './fixtures.mjs'
import { article, follow, inSight, mount, open, reader, settled, topOf } from './gantt-page.mjs'
import { five, one, shop, two } from './planned-fixtures.mjs'

const bundle = await build({
  stdin: { contents: "export { mountReader } from '@steamfield/relay/reader'", resolveDir: process.cwd() },
  bundle: true, minify: true, format: 'iife', globalName: 'Relay', write: false,
})

const provider = 'Move to the new card provider'
const plan = one.source.replace(shop, '').replace('provider shop.payments', 'provider shop.bank')
const inside = plan.replace('title Checkout rebuild', '').replace('view plan', 'view shop.orders')
const nested = await article(shop + inside)
const pageOfTwo = await article(two.source)
const pageOfFive = await article(five.source)
const button = (page, name) => page.getByRole('button', { name, exact: true })
const payments = (page) => button(page, 'Explore Payments').click()
const up = (page) => button(page, 'Back to Online shop').click()
const planned = (page, name = provider) =>
  page.locator('.relay-planned').getByRole('link', { name, exact: true })
const row = (page, id) => page.locator(`.relay-row[data-task="${id}"]`)
const focused = (link) => link.evaluate((el) => el === document.activeElement)
const historyOf = (page) => page.evaluate(() => [history.length, history.state, location.href])

async function atTask(page, id) {
  const target = row(page, id)
  assert.ok(await target.isVisible(), id)
  assert.ok(await focused(target), id + ' has focus')
  assert.ok(await inSight(target))
  const { y, height } = await target.boundingBox()
  assert.ok(Math.abs(y + height / 2 - page.viewportSize().height / 2) <= 1, id + ' is centered')
  assert.equal(await page.locator('.relay-visit, .relay-tag').count(), 0)
}

async function jump(page, link, id) {
  assert.ok(await link.isVisible(), 'planned task is linked')
  const { entries } = await reader(page)
  const url = page.url()
  await link.click()
  await atTask(page, id)
  assert.equal(page.url(), url)
  assert.equal((await reader(page)).entries, entries + 1)
}

test('on a phone a planned task opens its closed section and focuses the row in the middle', async (t) => {
  const page = await open(t, await article(read('Examples/plan-long')), { column: 328 })
  const section = page.locator('.relay-section:has([data-node="provider"])')
  await section.locator('summary').click()
  assert.equal(await section.evaluate((s) => s.open), false)
  await jump(page, planned(page), 'provider')
  assert.ok(await section.evaluate((s) => s.open))
})

for (const [where, name, id] of [
  ['count below the drawing', '2 more in Checkout rebuild', 'receipts'],
  ['last link in the text version', 'Gift cards', 'gifts'],
]) {
  test(`the ${where} leads to ${id} on a phone`, async (t) => {
    const page = await open(t, pageOfFive, { column: 328 })
    await payments(page)
    const link = id === 'receipts' ? planned(page, name)
      : page.locator('.relay-planned-rest').getByRole('link', { name, exact: true })
    await jump(page, link, id)
  })
}

test('Back finds the same link in Payments after opening Shop, and Forward repeats the jump', async (t) => {
  const page = await open(t, pageOfTwo)
  await page.evaluate(() => { history.scrollRestoration = 'manual' })
  await payments(page)
  const link = planned(page)
  assert.ok(await link.isVisible())
  await link.evaluate((el) => el.scrollIntoView({ block: 'center' }))
  const top = await topOf(link)
  await jump(page, link, 'provider')
  const { entries } = await reader(page)
  await up(page)
  assert.deepEqual((await reader(page)).views, ['plan', 'shop'])
  await page.goBack()
  await settled(page)
  const back = await reader(page)
  assert.deepEqual(back.views, ['plan', 'shop.payments'])
  assert.ok(await focused(link))
  assert.ok(back.ring)
  assert.equal(await topOf(link), top)
  await page.goForward()
  await settled(page)
  await atTask(page, 'provider')
  assert.equal((await reader(page)).entries, entries)
})

async function roundTrip(t) {
  const page = await open(t, pageOfTwo)
  await page.evaluate(() => { history.scrollRestoration = 'manual' })
  await follow(page, 'refunds')
  assert.ok(await page.locator('.relay-visit').isVisible())
  const link = planned(page)
  assert.ok(await link.isVisible())
  await link.evaluate((el) => el.scrollIntoView({ block: 'center' }))
  const top = await topOf(link)
  await jump(page, link, 'provider')
  return { page, link, top }
}

test('leaving a visit for another task ends it and Back retraces the two jumps in order', async (t) => {
  const { page, link, top } = await roundTrip(t)
  await page.goBack()
  await settled(page)
  assert.ok(await focused(link))
  assert.equal(await topOf(link), top, 'measured before the visit line disappeared')
  assert.equal(await page.locator('.relay-visit, .relay-tag').count(), 0)
  await page.goBack()
  assert.ok(await focused(row(page, 'refunds')))
})

test('going back two entries at once moves focus only to the first task', async (t) => {
  const { page } = await roundTrip(t)
  await page.evaluate(() => {
    window.stops = []
    document.addEventListener('focusin', ({ target }) => stops.push(target.dataset.task))
    history.go(-2)
  })
  await row(page, 'refunds').and(page.locator(':focus')).waitFor()
  await settled(page)
  assert.deepEqual(await page.evaluate(() => stops), ['refunds'])
})

test('a hidden plan opens before history changes and Back returns in the same explorer', async (t) => {
  const page = await open(t, nested)
  const before = await reader(page)
  assert.deepEqual(before.views, ['shop'])
  await page.evaluate(() => document.addEventListener('relay-view', () => {
    window.entriesOnOpen = history.length
  }, { once: true }))
  await jump(page, planned(page), 'provider')
  assert.equal(await page.evaluate(() => entriesOnOpen), before.entries)
  assert.deepEqual((await reader(page)).views, ['shop.orders'])
  await page.goBack()
  await settled(page)
  assert.deepEqual((await reader(page)).views, ['shop'])
  assert.ok(await focused(planned(page)))
})

test('a plan that fails to open gets neither a history entry nor a fragment jump', async (t) => {
  const page = await open(t, nested)
  const link = planned(page)
  assert.ok(await link.isVisible())
  await page.locator('figure[data-type=gantt]').evaluate((f) => f.removeAttribute('data-metrics'))
  const before = await historyOf(page)
  await link.click()
  await settled(page)
  assert.deepEqual((await reader(page)).views, [], 'the failed explorer shut down')
  assert.deepEqual(await historyOf(page), before)
})

for (const [gesture, options] of [['Ctrl-click', { ctrlKey: true }], ['another button', { button: 1 }]]) {
  test(`${gesture} on a planned task belongs to the browser`, async (t) => {
    const page = await open(t, pageOfTwo)
    const link = planned(page)
    assert.ok(await link.isVisible())
    const before = await reader(page)
    await page.evaluate(() => window.addEventListener('click', (event) => {
      window.handled = event.defaultPrevented
      event.preventDefault()
    }, { once: true }))
    await link.dispatchEvent('click', options)
    assert.equal(await page.evaluate(() => window.handled), false)
    assert.deepEqual(await reader(page), before)
  })
}

test('a click already handled by the host stays on the planned link', async (t) => {
  const page = await open(t, pageOfTwo)
  const link = planned(page)
  assert.ok(await link.isVisible())
  await link.evaluate((a) => a.addEventListener('click', (event) => event.preventDefault()))
  const before = await historyOf(page)
  await link.click()
  assert.ok(await focused(link))
  assert.deepEqual(await historyOf(page), before)
})

test('a standalone shop figure can follow its link to a plan mounted in another article', async (t) => {
  const page = await open(t, pageOfTwo + '<main></main>', { mount: false })
  await page.evaluate(() => {
    const shop = document.querySelectorAll('[data-relay-root]')[1]
    document.querySelectorAll('main')[1].append(shop.querySelector('figure'))
    shop.remove()
  })
  await mount(page)
  await jump(page, planned(page), 'provider')
})

for (const destination of ['destroyed article', 'standalone plan figure', 'missing plan']) {
  test(`a ${destination} leaves the planned link to the browser`, async (t) => {
    const page = await open(t, pageOfTwo, { mount: false })
    const figure = page.locator('figure[data-type=gantt]')
    const hash = '#' + await figure.getAttribute('id')
    if (destination === 'standalone plan figure')
      await figure.evaluate((f) => f.closest('[data-relay-root]').replaceWith(f))
    await mount(page)
    if (destination === 'destroyed article') await page.evaluate(() => articles[0].destroy())
    if (destination === 'missing plan') await figure.evaluate((f) => f.remove())
    const link = page.locator('.relay-planned').getByRole('link', { name: provider }).first()
    assert.ok(await link.isVisible())
    await link.click()
    await page.waitForURL((url) => url.hash === hash)
    assert.equal(await page.locator('.relay-row:focus').count(), 0)
  })
}

test('a planned link without a matching task still focuses the plan map', async (t) => {
  const page = await open(t, pageOfTwo)
  const link = planned(page)
  assert.ok(await link.isVisible())
  await link.evaluate((a) => { a.dataset.task = 'gone' })
  await link.click()
  assert.ok(await focused(page.locator('figure[data-type=gantt] .relay-map')))
  assert.equal((await reader(page)).hash, '')
})

for (const mode of ['history off', 'a router with a string for state']) {
  test(`a planned link with ${mode} focuses the task without changing history`, async (t) => {
    const page = await open(t, pageOfTwo)
    if (mode === 'history off')
      await page.locator('main').evaluate((host) => { host.dataset.relayHistory = 'off' })
    else await page.evaluate(() => history.replaceState('shop', ''))
    const before = await historyOf(page)
    assert.ok(await planned(page).isVisible())
    await planned(page).press('Enter')
    await atTask(page, 'provider')
    assert.deepEqual(await historyOf(page), before)
  })
}

test('Payments keeps its line through steps, reopening and article teardown', async (t) => {
  const source = one.source.replace('  %%@send charge', `  %%@send charge -> retries "Try again"
  %%@step again "A second try"
  %%@send charge`)
  const page = await open(t, await article(source), { reducedMotion: 'no-preference' })
  await payments(page)
  await settled(page)
  for (const name of ['Try', 'Again']) {
    await button(page, name).click()
    assert.equal(await button(page, name).getAttribute('aria-current'), 'step')
    assert.ok(await planned(page).isVisible())
  }
  await up(page)
  assert.equal(await planned(page).count(), 0)
  await payments(page)
  assert.ok(await planned(page).isVisible())
  await page.evaluate(() => articles[0].destroy())
  assert.ok(await planned(page).isVisible())
})

/** Use the worker built for Read. The published page helper already serves the figure and player styles. */
async function reading(t, { playing = false, second = false } = {}) {
  const page = await open(t, '<main></main>' + (second ? '<aside></aside>' : ''), {
    mount: false, reducedMotion: playing ? 'no-preference' : 'reduce',
  })
  await page.route('**/worker*.js', (route) =>
    route.fulfill({ path: '.qa/web' + new URL(route.request().url()).pathname }))
  await page.addStyleTag({ path: 'dist/reader/reader.css' })
  await page.addScriptTag({ content: bundle.outputFiles[0].text })
  if (playing) {
    await page.clock.install({ time: new Date('2027-01-19T12:00:00Z') })
    await page.clock.pauseAt(new Date('2027-01-19T12:01:00Z'))
  }
  await page.evaluate(() => {
    window.readers = [...document.querySelectorAll('main,aside')].map((host) =>
      Relay.mountReader(host, { worker: () => new Worker('/worker.js', { type: 'module' }) }).value)
  })
  async function show(text, { index = 0, update, status = 'valid' } = {}) {
    const result = await page.evaluate(async ([index, text, update]) => {
      const answer = await readers[index].update(text, update)
      return answer.ok ? answer.value.report.status : answer.diagnostics
    }, [index, text, update])
    assert.equal(result, status)
  }
  return { page, show }
}

const later = plan.replace('12d', '15d')
const other = plan.replace('view plan', 'view later')
  .replace(provider, 'Move again').replace('01-11', '02-11')
const line = (page) => page.locator('.relay-planned:visible')

test('Read updates the date without ending a visit or taking focus from the link', async (t) => {
  const { page, show } = await reading(t)
  await show(shop + plan)
  await follow(page, 'provider')
  assert.ok(await page.locator('.relay-visit').isVisible())
  assert.ok(await planned(page).isVisible())
  await planned(page).focus()
  assert.match(await line(page).innerText(), /11 to 22 January/)
  await show(shop + later)
  assert.match(await line(page).innerText(), /11 to 25 January/)
  assert.ok(await page.locator('.relay-visit').isVisible())
  assert.ok(await focused(planned(page)))
  await page.keyboard.press('Enter')
  assert.ok(await focused(row(page, 'provider')))
})

for (const rebuild of [false, true]) {
  test(`Read keeps the second plan’s link focused when Shop is ${rebuild ? 'rebuilt' : 'kept'}`, async (t) => {
    const { page, show } = await reading(t)
    await show(shop + plan + other)
    const link = planned(page, 'Move again')
    assert.ok(await link.isVisible())
    await link.focus()
    await show(shop + later + other, { update: rebuild ? { theme: 'light' } : {} })
    assert.ok(await focused(link))
    assert.equal(await link.getAttribute('data-relay-to'), 'later')
  })
}

test('Back after a shop edit finds the second plan even when the first has the same task ID', async (t) => {
  const { page, show } = await reading(t)
  await show(shop + plan + other)
  const link = planned(page, 'Move again')
  assert.ok(await link.isVisible())
  await link.click()
  assert.ok(await focused(row(page.locator('[data-relay-path=later]'), 'provider')))
  await show(shop.replace('orders[Orders]', 'orders[New orders]') + plan + other)
  await page.goBack()
  assert.ok(await focused(link))
})

test('Back leaves focus alone when an edit removed the planned link', async (t) => {
  const { page, show } = await reading(t)
  await show(shop + plan + other)
  const link = planned(page, 'Move again')
  assert.ok(await link.isVisible())
  const before = await reader(page)
  await link.click()
  assert.equal((await reader(page)).entries, before.entries + 1)
  await show(shop + plan + other.replace(':provider,', ':done, provider,'))
  assert.equal(await link.count(), 0)
  assert.ok(await planned(page).isVisible())
  await button(page, 'Charge').focus()
  await page.goBack()
  await settled(page)
  assert.ok(await focused(button(page, 'Charge')))
})

test('two readers with the same paths each follow their own plan in one jump', async (t) => {
  const { page, show } = await reading(t, { second: true })
  await show(shop + plan)
  await show(shop + plan, { index: 1 })
  await show(shop + later, { index: 1 })
  const aside = page.locator('aside')
  const link = planned(aside)
  assert.ok(await link.isVisible())
  const before = await reader(page)
  await link.click()
  assert.ok(await focused(row(aside, 'provider')))
  assert.equal((await reader(page)).entries, before.entries + 1)
  await page.goBack()
  assert.ok(await focused(link))
})

test('Read adds the first task and removes the last done task without replacing Shop', async (t) => {
  const { page, show } = await reading(t)
  await show(shop)
  const original = await page.locator('[data-relay-path=shop]').elementHandle()
  assert.equal(await line(page).count(), 0)
  await show(shop + plan)
  assert.ok(await planned(page).isVisible())
  await payments(page)
  assert.equal(await line(page).count(), 0)
  await up(page)
  assert.ok(await planned(page).isVisible())
  await show(shop + plan.replace(':provider,', ':done, provider,'))
  assert.equal(await line(page).count(), 0)
  await payments(page)
  await up(page)
  assert.equal(await line(page).count(), 0)
  assert.ok(await original.evaluate((el) => el.isConnected))
})

test('a broken plan clears both views in Read and its repair restores their current dates', async (t) => {
  const { page, show } = await reading(t)
  await show(two.source)
  const original = await page.locator('[data-relay-path=shop]').elementHandle()
  assert.ok(await planned(page).isVisible())
  await show(two.source.replace('2027-01-11', 'not-a-date'), { status: 'invalid' })
  assert.equal(await line(page).count(), 0)
  await payments(page)
  assert.equal(await line(page).count(), 0)
  await show(two.source.replace('12d', '15d'))
  assert.ok(await planned(page).isVisible())
  assert.match(await line(page).innerText(), /11 to 25 January/)
  await up(page)
  assert.ok(await planned(page).isVisible())
  assert.match(await line(page).innerText(), /11 to 25 January/)
  assert.ok(await original.evaluate((el) => el.isConnected))
})

test('an edit while printing updates the live text version in Payments', async (t) => {
  const { page, show } = await reading(t)
  await show(five.source)
  await payments(page)
  const gifts = page.locator('.relay-planned-rest').getByRole('link', { name: 'Gift cards' })
  assert.ok(await gifts.isVisible())
  await page.emulateMedia({ media: 'print' })
  await page.locator('.relay-print').waitFor()
  await show(five.source.replace('Gift cards', 'Gift vouchers'))
  await page.emulateMedia({ media: 'screen' })
  await page.locator('.relay-print').waitFor({ state: 'detached' })
  assert.equal(await gifts.count(), 0)
  await up(page)
  await payments(page)
  await page.locator('.relay-planned-rest').getByRole('link', { name: 'Gift vouchers' }).click()
  assert.ok(await focused(row(page, 'gifts')))
})

for (const first of [true, false]) {
  test(`the story plays on when Read ${first ? 'finishes the first article' : 'edits the date'}`, async (t) => {
    const { page, show } = await reading(t, { playing: true })
    if (first) {
      await page.evaluate(() => {
        window.earlyLines = []
        document.querySelector('main').addEventListener('relay-progress', () => {
          earlyLines.push(document.querySelectorAll('.relay-planned a').length)
          if (earlyLines.length === 1) document.querySelector('.relay-play').click()
        })
      })
      await show(shop + plan)
      assert.deepEqual(await page.evaluate(() => earlyLines), [0, 0])
      assert.ok(await planned(page).isVisible())
    } else {
      await show(shop + plan)
      assert.ok(await planned(page).isVisible())
      await button(page, 'Play from start').click()
      await show(shop + later)
      assert.match(await line(page).innerText(), /11 to 25 January/)
    }
    assert.ok(await button(page, 'Pause').isVisible())
    await page.clock.resume()
    await page.waitForFunction(() => readers[0].current(0).player.snapshot().time > 0)
    assert.ok(await planned(page).isVisible())
  })
}
