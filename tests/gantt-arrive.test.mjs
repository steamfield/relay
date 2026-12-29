/** Following a task on a published page, up to the moment the reader can explore the system. */
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { build } from 'esbuild'
import { bodies, document as read, value } from './fixtures.mjs'
import { article, follow, inSight, mount, open, reader, settled, system, task, topOf } from './gantt-page.mjs'

const fence = (...lines) => ['~~~mermaid', ...lines, '~~~', ''].join('\n')
const example = read('Examples/plan')
const short = await article(example)
const long = read('Examples/plan-long')
// The sequence's original participants all belong to Shop. Give Payments a participant of its own.
const store = await article(long
  .replace('  alt Approved', '  payments->>retries: Try again\n  alt Approved')
  .replace('  section Getting ready', `  %%@changes gifts shop.payments.retries
  %%@changes tax shop.history.order
  section Getting ready`))

const button = (root, name) => root.getByRole('button', { name, exact: true })
const line = (page) => page.locator('.relay-visit')
const map = (page) => page.locator('figure[data-type=gantt] .relay-map')
const text = (page, id) => page.locator(`figcaption a[data-task="${id}"]`)
const provider = 'Move to the new card provider'
const changes = 'changes Payments and Card provider'

async function says(page, sentence, ...buttons) {
  const visit = line(page)
  assert.equal(await visit.count(), 1)
  assert.equal(await visit.getAttribute('role'), 'status')
  assert.equal((await visit.innerText()).replace(/\s+/g, ' '), sentence + ' ' + buttons.at(-1))
  assert.equal(await visit.getByRole('button').count(), buttons.length)
  for (const name of buttons) assert.ok(await button(visit, name).isVisible(), name)
}

test('clicking the task name focuses the explanation above the shop and names both changes', async (t) => {
  const page = await open(t, short)
  await follow(page, 'provider')
  await says(page, provider + ' ' + changes + ', 11 to 22 January',
    'Payments', 'Card provider', 'Return to Checkout rebuild')
  const shop = system(page, 'Online shop')
  assert.equal(await shop.locator(':scope > .relay-visit:first-child:focus').count(), 1)
  assert.equal(await line(page).getAttribute('tabindex'), '-1')
  assert.equal(await topOf(line(page)), 0)
})

for (const [where, x] of [['bar', 680], ['empty end of the strip', 960]]) {
  test(`the ${where} follows the drawn link through the keyboard row`, async (t) => {
    const page = await open(t, short)
    await page.evaluate(() => document.addEventListener('click', (event) => {
      window.drawn = !!event.target.closest('svg a[data-task=provider]')
    }, { once: true }))
    await follow(page, 'provider', { x, y: 24 })
    assert.ok(await page.evaluate(() => window.drawn))
    assert.ok(await line(page).isVisible())
  })
}

test('tapping a task opens Orders and puts the way back below the words at phone width', async (t) => {
  const page = await open(t, store, { column: 328, touch: true })
  await task(page, 'refunds').locator('.face').tap()
  assert.deepEqual((await reader(page)).views, ['plan', 'shop.orders'])
  await says(page, 'Refunds in one click changes Paid and Refunded in Orders, 3 to 21 May',
    'Paid', 'Refunded', 'Return to A new shop')
  const back = await button(line(page), 'Return to A new shop').boundingBox()
  const part = await button(line(page), 'Refunded').boundingBox()
  assert.ok(back.height >= 44 && back.y >= part.y + part.height)
  const width = await line(page).evaluate((el) => {
    const style = getComputedStyle(el)
    return el.clientWidth - parseFloat(style.paddingLeft) - parseFloat(style.paddingRight)
  })
  assert.ok(Math.abs(back.width - width) <= 1)
})

test('Tab reaches each linked task once before the text version, and Enter follows the row', async (t) => {
  const page = await open(t, short)
  await map(page).focus()
  for (const [id, name] of [
    ['retries', 'Retry failed charges, changes Payments'],
    ['provider', provider + ', ' + changes],
  ]) {
    await page.keyboard.press('Tab')
    const row = map(page).getByRole('link', { name, exact: true })
    assert.equal(await row.and(page.locator(':focus')).count(), 1, name)
    const current = await reader(page)
    assert.equal(current.task, id)
    assert.ok(current.ring)
    assert.equal(await row.getAttribute('data-relay-to'), 'shop')
    assert.equal(await row.getAttribute('href'), await text(page, id).getAttribute('href'))
    await aligned(page, id)
  }
  await page.keyboard.press('Tab')
  assert.equal(await page.locator('figcaption a[data-task=retries]:focus').count(), 1)
  await page.keyboard.press('Shift+Tab')
  await page.keyboard.press('Enter')
  assert.ok(await line(page).isVisible())
  assert.ok(await button(line(page), 'Card provider').isVisible())
})

async function aligned(page, id) {
  const row = await map(page).locator(`.relay-row[data-task="${id}"]`).boundingBox()
  const ring = await task(page, id).locator('.relay-ring').boundingBox()
  for (const side of ['x', 'y', 'width', 'height']) {
    assert.ok(Math.abs(row[side] - ring[side]) <= 1, `${id} row differs from its outline in ${side}`)
  }
}

test('closing Payments removes its rows from Tab and moves the next section’s links with it', async (t) => {
  const page = await open(t, store, { column: 328 })
  const rows = map(page).getByRole('link')
  assert.equal(await rows.count(), 7)
  await map(page).locator('summary', { hasText: 'Payments' }).click()
  await settled(page)
  assert.deepEqual(await rows.evaluateAll((links) => links.map((a) => a.dataset.task)), ['carts', 'email'])
  await aligned(page, 'carts')
  await map(page).locator('summary').last().focus()
  await page.keyboard.press('Tab')
  assert.equal((await reader(page)).task, 'carts')
})

test('Enter on the text version opens the order table', async (t) => {
  const page = await open(t, store)
  await text(page, 'tax').press('Enter')
  assert.deepEqual((await reader(page)).views, ['plan', 'shop.history'])
  assert.ok(await button(line(page), 'Order').isVisible())
})

test('an untitled plan names all six classes and reads punctuation and Arabic as text', async (t) => {
  const chart = fence('gantt', '%%@relay 1', '%%@view plan',
    '%%@changes edit model.A model.B model.C model.D model.E model.F',
    'Check < 5 "مرحبا" :edit, 2027-01-04, 1d')
  const model = fence('classDiagram', 'A --> B', 'B --> C', 'C --> D', 'D --> E', 'E --> F',
    '%%@relay 1', '%%@view model "Model"')
  const page = await open(t, await article(chart + model))
  await follow(page, 'edit')
  assert.deepEqual((await reader(page)).views, ['plan', 'model'])
  await says(page, 'Check < 5 "مرحبا" changes A, B, C, D, E and F, 4 January',
    'A', 'B', 'C', 'D', 'E', 'F', 'Return to the plan')
})

test('a whole system is named without offering a part to press', async (t) => {
  const source = example.replace('provider shop.payments shop.bank', 'provider shop')
  const page = await open(t, await article(source))
  await follow(page, 'provider')
  await says(page, provider + ' changes Online shop, 11 to 22 January', 'Return to Checkout rebuild')
})

for (const start of ['Shop', 'Orders']) {
  test(`from ${start}, a change inside Payments opens its sequence with a way back to Shop`, async (t) => {
    const page = await open(t, store)
    if (start === 'Orders') await button(page, 'Explore Orders').click()
    await follow(page, 'gifts')
    assert.deepEqual((await reader(page)).views, ['plan', 'shop.payments'])
    await button(page, 'Back to Shop').click()
    assert.deepEqual((await reader(page)).views, ['plan', 'shop'])
    assert.ok(await button(line(page), 'retries').isVisible())
  })
}

test('arriving in the view already open keeps the reader’s way back through Orders', async (t) => {
  const page = await open(t, store)
  await button(page, 'Explore Orders').click()
  await button(page, 'Views').click()
  await button(page.getByRole('navigation'), 'Payments').click()
  assert.ok(await button(page, 'Back to Orders').isVisible())
  await follow(page, 'gifts')
  await button(page, 'Back to Orders').click()
  assert.deepEqual((await reader(page)).views, ['plan', 'shop.orders'])
})

test('the second plan replaces the first line before the explorer zooms into Orders', async (t) => {
  const second = fence('gantt', 'title Returns', '%%@relay 1', '%%@view returns',
    '%%@changes totals shop.orders.paid', 'Correct totals :totals, 2027-05-04, 1d')
  const page = await open(t, await article(long + '\n' + second), { reducedMotion: 'no-preference' })
  await follow(page, 'provider')
  await settled(page)
  assert.ok(await button(line(page), 'Return to A new shop').isVisible())
  await page.evaluate(() => document.addEventListener('relay-view', ({ target }) => {
    window.during = [...target.querySelectorAll('.relay-visit')].map((el) => el.innerText)
  }, { once: true }))
  await follow(page, 'totals')
  const during = await page.evaluate(() => window.during)
  assert.equal(during.length, 1)
  assert.match(during[0], /Correct totals/)
  await settled(page)
  await says(page, 'Correct totals changes Paid in Orders, 4 May', 'Paid', 'Return to Returns')
})

test('leaving a plan inside the shop keeps the explanation in that same explorer', async (t) => {
  const [plan, shop] = bodies('Examples/plan')
  const inside = plan.replace('title Checkout rebuild', '').replace('@view plan', '@view shop.checkout')
  const page = await open(t, await article(fence(shop) + fence(inside)))
  await button(page, 'Explore Checkout').click()
  await follow(page, 'provider')
  await settled(page)
  assert.deepEqual((await reader(page)).views, ['shop'])
  assert.ok(await button(line(page), 'Payments').isVisible())
})

test('a failed opening leaves the reader on the task and the other system still opens', async (t) => {
  const mail = fence('flowchart LR', 'queue --> inbox[Inbox]', '%%@relay 1', '%%@view mail "Mail"')
  const source = long.replace('email shop.orders shop.email', 'email mail.inbox') + '\n' + mail
  const page = await open(t, await article(source))
  const link = text(page, 'refunds')
  const orders = page.locator(await link.getAttribute('href'))
  // Damage the destination after the explorer has accepted it, so open itself fails.
  await orders.evaluate((el) => el.removeAttribute('data-metrics'))
  await link.focus()
  const before = await reader(page)
  await link.press('Enter')
  await settled(page)
  assert.deepEqual(await reader(page), { ...before, views: ['plan', 'mail'] })
  assert.equal(await page.locator('.relay-visit, .relay-tag').count(), 0)
  assert.ok(await orders.isVisible())
  await follow(page, 'email')
  assert.ok(await button(system(page, /^Mail$/).locator('.relay-visit'), 'Inbox').isVisible())
})

const phone = { column: 328, reducedMotion: 'no-preference' }

test('arriving mid-step pauses the story at the same time and uncrops the phone map', async (t) => {
  const page = await open(t, store, phone)
  const time = page.getByRole('slider', { name: 'Playback time in milliseconds' })
  await time.fill('4200')
  assert.equal(await page.locator('.relay-scope:visible').getAttribute('aria-pressed'), 'false')
  // Resume and follow in one turn, so no frame can advance the clock between them.
  await text(page, 'provider').evaluate((link) => {
    const play = document.querySelector('.relay-play')
    play.click()
    if (play.innerText !== 'Pause') throw new Error('Story did not start')
    link.click()
  })
  await settled(page)
  assert.ok(await button(page, 'Continue').isVisible())
  assert.equal(await page.locator('.relay-position:visible').innerText(), 'Paused · Step 2 of 4')
  assert.equal(await time.inputValue(), '4200')
  assert.equal(await page.locator('.relay-scope:visible').getAttribute('aria-pressed'), 'true')
  assert.ok(await button(page, 'Explore Payments').isVisible())
})

test('an untouched story stays in preview and a full map stays full', async (t) => {
  const page = await open(t, store, phone)
  const scope = page.locator('.relay-scope:visible')
  await scope.click()
  assert.equal(await scope.getAttribute('aria-pressed'), 'true')
  await follow(page, 'provider')
  await settled(page)
  assert.ok(await line(page).isVisible())
  assert.equal(await scope.getAttribute('aria-pressed'), 'true')
  assert.equal(await page.locator('.relay-position:visible').innerText(), 'Preview · Step 1 of 4')
  assert.ok(await button(page, 'Play from start').isVisible())
})

test('a name still brings its part into sight when the part has no button', async (t) => {
  const page = await open(t, store, { column: 328 })
  await follow(page, 'provider')
  await settled(page)
  const card = button(line(page), 'Card provider')
  assert.ok(await card.isVisible())
  const part = task(page, 'bank').locator('.face')
  assert.equal(await inSight(part), false)
  await card.click()
  await settled(page)
  assert.ok(await inSight(part))
})

test('each name centers and focuses its part on a phone, even from inside Payments', async (t) => {
  const bank = fence('flowchart LR', 'request --> reply', '%%@relay 1', '%%@view shop.bank')
  const page = await open(t, await article(long + '\n' + bank), phone)
  await follow(page, 'provider')
  await settled(page)
  assert.ok(await line(page).isVisible())
  for (const name of ['Payments', 'Card provider']) {
    await button(line(page), name).click()
    await settled(page)
    assert.deepEqual((await reader(page)).views, ['plan', 'shop'])
    const opener = button(page, 'Explore ' + name)
    assert.equal(await opener.evaluate((el) => el === document.activeElement), true)
    assert.ok(await inSight(opener))
    const { y, height } = await opener.boundingBox()
    assert.ok(Math.abs(y + height / 2 - page.viewportSize().height / 2) <= 1, name)
    if (name === 'Payments') {
      await page.keyboard.press('Enter')
      await settled(page)
      assert.deepEqual((await reader(page)).views, ['plan', 'shop.payments'])
    }
  }
})

for (const motion of ['reduce', 'no-preference']) {
  test(`scrolling with motion set to ${motion} respects the site's reserved space`, async (t) => {
    const page = await open(t, short, { reducedMotion: motion })
    await page.addStyleTag({ content: 'html { scroll-padding-top: 64px }' })
    await page.evaluate(() => window.addEventListener('click', () => {
      window.atClick = document.querySelector('.relay-visit')?.getBoundingClientRect().top
    }, { once: true }))
    await follow(page, 'provider')
    assert.ok(await line(page).isVisible())
    const atClick = await page.evaluate(() => window.atClick)
    if (motion === 'reduce') assert.equal(Math.round(atClick), 64)
    else assert.ok(atClick > 64, 'the page jumped at once')
    await settled(page)
    assert.equal(await topOf(line(page)), 64)
  })
}

test('a task with no change has no link and clicking it stays in the plan', async (t) => {
  const page = await open(t, short)
  await follow(page, 'cut')
  assert.equal(await page.locator('a[data-task=cut]').count(), 0)
  assert.equal(await line(page).count(), 0)
  assert.equal((await reader(page)).hash, '')
})

test('a missing destination leaves muted words without an arrow or a Tab stop in either version', async (t) => {
  const mail = fence('flowchart LR', 'queue --> inbox', '%%@relay 1', '%%@view mail "Mail"')
  const page = await open(t, await article(mail + example), { mount: false })
  await system(page, 'Online shop').evaluate((root) => root.remove())
  await mount(page)
  await settled(page)
  assert.equal(await page.evaluate(() => articles[0].current().path), 'mail')
  const drawn = task(page, 'provider')
  assert.equal(await drawn.locator('.relay-changes').textContent(), 'Changes Payments and Card provider')
  const fill = (selector) => drawn.locator(selector).evaluate((el) => getComputedStyle(el).fill)
  assert.equal(await fill('.relay-changes'), await fill('[data-fill=muted]'))
  assert.equal(await text(page, 'provider').innerText(), 'Changes Payments and Card provider')
  assert.equal(await text(page, 'provider').evaluate((el) => getComputedStyle(el).textDecorationLine), 'none')
  assert.equal(await page.locator('a[data-task][href]').count(), 0)
  await follow(page, 'provider')
  assert.equal((await reader(page)).hash, '')
  assert.equal(await page.evaluate(() => articles[0].current().path), 'plan')
  await map(page).focus()
  await page.keyboard.press('Tab')
  assert.equal((await reader(page)).task, undefined)
})

for (const [kind, options] of [
  ['a figure outside the mounted article', { outside: true }],
  ['damaged plan data', { damaged: true }],
  ['a blocked plan script', { missing: true }],
]) {
  test(`${kind} leaves the task readable and follows the plain link`, async (t) => {
    const page = await open(t, short, { mount: false, missing: options.missing })
    const shop = system(page, 'Online shop')
    if (options.outside) {
      await shop.evaluate((root) => document.body.append(root, document.querySelector('main > :last-child')))
    } else if (options.damaged) {
      await page.locator('[data-relay-plan]').evaluate((el) => {
        el.textContent = JSON.stringify({ ...JSON.parse(el.textContent), version: 2 })
      })
    }
    const warnings = options.missing ? ['Could not load the code that plays a gantt diagram.'] : []
    assert.deepEqual(await mount(page), warnings)
    if (!options.outside) assert.equal(await map(page).getByRole('link').count(), 0)
    const figure = shop.locator('figure').first()
    const hash = '#' + await figure.getAttribute('id')
    assert.equal(await task(page, 'provider').locator('text').first().textContent(), provider)
    assert.equal(await text(page, 'provider').getAttribute('href'), hash)
    await follow(page, 'provider')
    assert.equal((await reader(page)).hash, hash)
    assert.equal(await topOf(figure), 0)
    assert.equal(await line(page).count(), 0)
  })
}

for (const gesture of ['Ctrl-click', 'middle-click']) {
  test(`${gesture} on a linked task is left to the browser`, async (t) => {
    const page = await open(t, short)
    await page.evaluate(() => {
      // Observe the event after Relay, then keep the browser from opening another tab.
      for (const type of ['click', 'auxclick']) window.addEventListener(type, (event) => {
        window.handled = event.defaultPrevented
        event.preventDefault()
      })
    })
    const name = task(page, 'provider').locator('text').first()
    // On macOS a physical Ctrl-click opens the context menu instead of firing click.
    if (gesture === 'Ctrl-click') await name.dispatchEvent('click', { ctrlKey: true })
    else await name.click({ button: 'middle' })
    assert.equal(await page.evaluate(() => window.handled), false)
    assert.equal(await line(page).count(), 0)
    assert.equal((await reader(page)).hash, '')
  })
}

test('Space follows a task to the open story at its chosen step and returns to the plan', async (t) => {
  const page = await open(t, store.replace('<main>', '<main data-relay-history="off">'))
  await button(page, 'Charge').click()
  const place = () => page.evaluate(() => {
    const { element, path, step } = articles[0].current()
    return [element.contains(document.activeElement), path, step]
  })
  await map(page).getByRole('link', { name: /^Move to the new card provider/ }).press('Space')
  assert.deepEqual(await place(), [true, 'shop', 'charge'])
  await button(line(page), 'Return to A new shop').press('Space')
  assert.deepEqual(await place(), [true, 'plan', undefined])
})

test('the tall playback panel moves out of the way while a map button has keyboard focus', async (t) => {
  const tall = await article(long.replace('flowchart LR', 'flowchart TB'))
  const page = await open(t, tall, { height: 640 })
  const panel = page.getByRole('group', { name: 'Playback', exact: true })
  const position = () => panel.evaluate((el) => getComputedStyle(el).position)
  assert.equal(await position(), 'sticky')
  await page.keyboard.press('Tab')
  const payments = page.locator('.relay-map').getByRole('button', { name: 'Explore Payments' })
  await payments.focus()
  await payments.evaluate((el) => el.scrollIntoView({ block: 'start' }))
  assert.equal(await position(), 'static')
  const { y, height } = await panel.boundingBox()
  assert.ok(y + height <= (await payments.boundingBox()).y)
  await button(page, 'Charge').focus()
  assert.equal(await position(), 'sticky')
})

async function liveReader(t, source, selection) {
  const page = await open(t, '<main data-relay-history="off"></main>', {
    mount: false, reducedMotion: 'no-preference',
  })
  const bundle = await build({
    stdin: { contents: "export { mountReader } from '@steamfield/relay/reader'", resolveDir: process.cwd() },
    bundle: true, write: false, globalName: 'Relay',
  })
  await page.addScriptTag({ content: bundle.outputFiles[0].text })
  value(await page.evaluate(async ({ source, selection }) => {
    window.live = Relay.mountReader(document.querySelector('main')).value
    const { ok, diagnostics } = await live.update(source, selection)
    return { ok, diagnostics }
  }, { source, selection }))
  return page
}

test('the live reader follows a click to an already open shop and returns to the plan', async (t) => {
  const page = await liveReader(t, long, { path: 'shop', step: 'charge' })
  const place = () => page.evaluate(() => {
    const { element, path, step, player } = live.current()
    return [element.contains(document.activeElement), path, step, player.snapshot().time]
  })
  await follow(page, 'provider')
  assert.deepEqual(await place(), [true, 'shop', 'charge', 3900])
  await button(line(page), 'Return to A new shop').press('Enter')
  assert.deepEqual(await place(), [true, 'plan', undefined, 0])
})

test('a lone story keeps the last finished step across a redraw and clears it on replay', async (t) => {
  const source = fence(bodies('Examples/shop')[0].replace(/.*%%@view .*/, ''))
  const page = await liveReader(t, source, { blockIndex: 0, step: 'paid' })
  const places = await page.evaluate(async (source) => {
    const place = () => [live.current().step, live.current().player.snapshot().time]
    const initial = place()
    live.current().player.seek(3500)
    const scrubbed = place()
    await live.update(source, { mode: 'dark' })
    const restored = place()
    live.current().player.replay()
    return [initial, scrubbed, restored, place()]
  }, source)
  assert.deepEqual(places, [['paid', 8500], ['charge', 3500], ['charge', 3500], [undefined, 0]])
})
