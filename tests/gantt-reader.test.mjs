/** Links, stories and visits of a plan, through every edit in Read and in VS Code's panel. */
import test, { after, before } from 'node:test'
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync, writeFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { build } from 'esbuild'
import { chromium } from 'playwright-core'
import { prepareDocument } from '@steamfield/relay/publish'
import { webServer } from '../scripts/web/server.mjs'
import { document as read, value } from './fixtures.mjs'

const fence = (body) => '```mermaid\n' + body.trim() + '\n```\n\n'
const plan = fence(`
gantt
  title Checkout rebuild
  dateFormat YYYY-MM-DD
  %%@relay 1
  %%@view plan
  %%@changes provider shop.payments shop.bank
  %%@changes retries shop.payments.retries shop.payments.rules
  section Payments
  Retry failed charges :done, retries, 2027-01-04, 5d
  Move to the new card provider :active, provider, 2027-01-11, 10d
`)
const store = fence(`
flowchart LR
  orders[Orders] --> payments[Payments]
  payments --> bank[Card provider]
  %%@relay 1
  %%@view shop "Online shop"
  %%@step order "An order comes in"
  %%@send orders -> payments "Order 1042"
  %%@step charge "Payments charges the card"
  %%@send payments -> bank "Charge $42"
`)
const inside = fence(`
flowchart LR
  rules[Card rules] --> retries[Retries]
  %%@relay 1
  %%@view shop.payments
`)
const mail = fence(`
flowchart LR
  queue[Queue] --> sender[Email]
  %%@relay 1
  %%@view mail "Mail"
`)
const shop = store + inside
const intro = 'What happens in January.\n\n'
const between = 'The shop is below.\n\n'
const whole = intro + plan + between + shop
/** Where the tasks of `plan` lead. `retries` names two parts of Payments, so it opens Payments. */
const led = ['plan: provider -> shop', 'plan: retries -> shop.payments']

/** Changes exactly one place, so an edit of a fixture can't turn into no edit. */
function swap(text, from, to) {
  assert.equal(text.split(from).length, 2, from + ' is there once')
  return text.replace(from, () => to)
}
const longerPlan = (text, days) => swap(text, '2027-01-11, 10d', `2027-01-11, ${days}d`)
/** A part that no task names, so the plan says the same as before. */
const otherOrders = (text, name) => swap(text, 'orders[Orders]', `orders[${name}]`)

const server = webServer()
let browser, url, dir, relay, site
before(async () => {
  const bundle = async (contents, globalName) => {
    const { outputFiles } = await build({
      stdin: { contents, resolveDir: process.cwd() }, bundle: true, format: 'iife', globalName, write: false,
    })
    return outputFiles[0].text
  }
  await new Promise((done) => server.listen(0, '127.0.0.1', done))
  url = 'http://127.0.0.1:' + server.address().port + '/relay/'
  browser = await chromium.launch()
  relay = await bundle("export { mountReader } from '@steamfield/relay/reader'", 'Relay')
  site = await bundle(readFileSync('apps/site/mount.mjs', 'utf8'))
  dir = mkdtempSync(join(tmpdir(), 'relay-gantt-reader-'))
  const archive = join(dir, 'host.vsix')
  execFileSync(process.execPath, ['apps/vscode/build.mjs', archive])
  execFileSync('unzip', ['-q', archive, '-d', dir])
  mkdirSync(join(dir, 'node_modules/vscode'), { recursive: true })
  writeFileSync(join(dir, 'node_modules/vscode/index.js'), 'module.exports=globalThis.relayEditorTest')
})
after(async () => {
  server.close()
  await browser?.close()
  delete globalThis.relayEditorTest
  if (dir) rmSync(dir, { recursive: true, force: true })
})

/** A page that fails its test on any script error. */
async function blank(t, { width = 1120, reducedMotion = 'reduce' } = {}) {
  const page = await browser.newPage({ viewport: { width, height: 800 }, reducedMotion })
  const errors = []
  page.on('pageerror', (error) => errors.push(error.message))
  t.after(async () => {
    await page.close()
    assert.deepEqual(errors, [])
  })
  page.setDefaultTimeout(5000)
  return page
}

const served = (body) => '<!doctype html><meta charset="utf-8"><link rel="stylesheet" href="./reader.css">' +
  '<style>body{margin:16px}</style>' + body

/**
 * A page with a reader in `main` and another in `aside`, which compile in a worker as Read does. `show` updates
 * the first and returns the status of the document.
 */
async function reading(t, options) {
  const page = await blank(t, options)
  await page.route(url + 'test.html', (route) =>
    route.fulfill({ contentType: 'text/html', body: served('<main></main><aside></aside>') }))
  await page.goto(url + 'test.html')
  await page.addScriptTag({ content: relay })
  await page.evaluate(() => {
    const mount = (host) => Relay.mountReader(document.querySelector(host), {
      worker: () => new Worker('./worker.js', { type: 'module' }),
    }).value
    window.reader = mount('main')
    window.second = mount('aside')
    window.said = (result) => (result.ok ? result.value.report.status : result.diagnostics[0].code)
  })
  const show = (markdown, update) =>
    page.evaluate(async ([markdown, update]) => said(await reader.update(markdown, update)), [markdown, update])
  return { page, show }
}

/**
 * Where every link of every task leads, once for each answer. The links in both drawings, over the rows and in the
 * text version have to agree, or a task is here twice. A figure in the other host doesn't count as there. What a
 * system says about planned tasks leads the other way, so it isn't counted.
 */
const links = (page, host = 'main') => page.evaluate((selector) => {
  const host = document.querySelector(selector)
  const views = [...host.querySelectorAll('[data-relay-index]')].flatMap((index) => JSON.parse(index.textContent).views)
  const path = (id) => views.find(({ figureId }) => figureId === id)?.path
  const found = [...host.querySelectorAll('a[data-relay-to]:not(.relay-planned a, .relay-planned-rest a)')].map((link) => {
    const id = link.getAttribute('href')?.slice(1)
    const figure = id && document.getElementById(id)
    const where = id === undefined ? 'nowhere' : figure && host.contains(figure) ? path(id) : 'a figure that is gone'
    return `${path(link.closest('figure')?.id)}: ${link.dataset.task} -> ${where}`
  })
  return [...new Set(found)].sort()
}, host)
/** The same without the links that were taken off, for a task that leads nowhere for now. */
const addresses = async (page, host) => (await links(page, host)).filter((link) => !link.endsWith('nowhere'))

const figure = (page, title, host = 'main') => page.locator(host + ' figure:not([data-relay-away])')
  .filter({ has: page.locator('figcaption > strong', { hasText: title }) })
const task = (page, id, title = 'Checkout rebuild', host = 'main') =>
  figure(page, title, host).locator(`[data-layout]:visible [data-node="${id}"]`)

/** Clicks a task on its name, and returns the open view of each set of diagrams, and the address's hash. */
async function follow(page, id, title, host = 'main') {
  await task(page, id, title, host).locator('text').first().click()
  return page.evaluate((host) => [
    ...[...document.querySelectorAll(host + ' [data-relay-active]')].map((root) => root.dataset.relayPath),
    location.hash,
  ], host)
}

/** Follows both tasks. The second has to bring the shop back out of Payments, where the first went. */
async function followBoth(page, host = 'main') {
  assert.deepEqual(await follow(page, 'retries', undefined, host), ['plan', 'shop.payments', ''])
  assert.deepEqual(await follow(page, 'provider', undefined, host), ['plan', 'shop', ''])
}

/** What a task says it changes, in the drawing. The arrow is there when it leads somewhere. */
const words = async (page, id, title) =>
  (await task(page, id, title).locator('.relay-changes').allTextContents()).join(' ').replaceAll('\u00a0', ' ')

const step = (page, name) => page.locator('main').getByRole('button', { name, exact: true })
const shownStep = (page, index) => page.evaluate((i) => reader.current(i).player.snapshot().step, index)

/** Marks what is on the page, to tell later which diagrams were left alone. */
const mark = (page) => page.evaluate(() => {
  for (const figure of document.querySelectorAll('main figure')) figure.marked = true
})
const kept = (page, title) => figure(page, title).evaluate((figure) => figure.marked === true)

test('edits in turn on the plan and the shop leave working links and the story at its step', async (t) => {
  const { page, show } = await reading(t)
  await show(whole)
  await step(page, 'Charge').click()
  let text = whole
  for (const [days, name] of [[12, 'Order desk'], [14, 'Baskets']]) {
    const edits = [
      (from) => from.replace(/(2027-01-11, )\d+d/, `$1${days}d`),
      (from) => from.replace(/orders\[.*?\]/, `orders[${name}]`),
    ]
    for (const edit of edits) {
      const next = edit(text)
      assert.notEqual(next, text)
      text = next
      assert.equal(await show(text), 'valid')
      assert.deepEqual(await links(page), led)
      await followBoth(page)
      assert.equal(await shownStep(page, 1), 'charge')
    }
  }
  assert.match(await figure(page, 'Online shop').innerText(), /Baskets/)
})

test('twenty edits in turn on a long plan and its shop leave every link working', { timeout: 60000 }, async (t) => {
  const { page, show } = await reading(t)
  const long = read('Examples/plan-long')
  await show(long)
  for (let i = 1; i <= 20; i++) {
    const text = i % 2
      ? swap(long, '2027-08-02, 20d', `2027-08-02, ${20 + i}d`)
      : swap(long, 'checkout[Checkout]', `checkout[Checkout ${i}]`)
    assert.equal(await show(text), 'valid')
    assert.deepEqual(await links(page), [
      'plan: carts -> shop', 'plan: email -> shop', 'plan: provider -> shop',
      'plan: refunds -> shop.orders', 'plan: retries -> shop',
    ], 'after edit ' + i)
  }
  assert.deepEqual(await follow(page, 'refunds', 'A new shop'), ['plan', 'shop.orders', ''])
  assert.deepEqual(await follow(page, 'provider', 'A new shop'), ['plan', 'shop', ''])
})

test('an edit of the shop that changes nothing the plan says leaves the plan in place', async (t) => {
  const { page, show } = await reading(t)
  await show(whole)
  await mark(page)
  await show(otherOrders(whole, 'Order desk'))
  assert.deepEqual([await kept(page, 'Checkout rebuild'), await kept(page, 'Online shop')], [true, false])
  assert.deepEqual(await links(page), led)
  await followBoth(page)
})

test('an edit of the plan leaves the shop in place, and the new plan leads to it', async (t) => {
  const { page, show } = await reading(t)
  await show(whole)
  await mark(page)
  await show(longerPlan(whole, 12))
  assert.deepEqual([await kept(page, 'Checkout rebuild'), await kept(page, 'Online shop')], [false, true])
  assert.deepEqual(await links(page), led)
  await followBoth(page)
})

test('an edit of the words around them leaves both diagrams in place, with working links', async (t) => {
  const { page, show } = await reading(t)
  await show(whole)
  await mark(page)
  await show('# January\n\nA new first paragraph.\n\n' + swap(whole, between, 'Look at the shop below.\n\n'))
  assert.match(await page.locator('main').innerText(), /A new first paragraph[\s\S]*Look at the shop below/)
  assert.deepEqual([await kept(page, 'Checkout rebuild'), await kept(page, 'Online shop')], [true, true])
  assert.deepEqual(await links(page), led)
  await followBoth(page)
})

test('a part that gets another name in the shop gets it in the plan', async (t) => {
  const { page, show } = await reading(t)
  await show(whole)
  assert.equal(await words(page, 'provider'), 'Changes Payments and Card provider →')
  await show(swap(whole, 'payments[Payments]', 'payments[Billing]'))
  assert.equal(await words(page, 'provider'), 'Changes Billing and Card provider →')
  const text = await figure(page, 'Checkout rebuild').locator('figcaption').textContent()
  assert.match(text, /Changes Billing and Card provider/)
  assert.deepEqual(await links(page), led)
  await followBoth(page)
})

test('a story that plays goes on to its end through an edit of the plan and of the words', async (t) => {
  const { page, show } = await reading(t, { reducedMotion: 'no-preference' })
  const second = '  %%@step charge "Payments charges the card"\n  %%@send payments -> bank "Charge $42"\n'
  const short = swap(whole, second, '')
  await show(short)
  const story = figure(page, 'Online shop')
  await story.getByRole('button', { name: /^Play( from start)?$/ }).click()
  await show(longerPlan(short, 12))
  await show(longerPlan(swap(short, between, 'Look below.\n\n'), 12))
  // Nobody presses Play again.
  await story.getByRole('button', { name: 'Replay', exact: true }).waitFor({ timeout: 20000 })
  assert.deepEqual(await links(page), led)
})

test('a shop that breaks takes the links off, and its repair puts them and the step back', async (t) => {
  const { page, show } = await reading(t)
  await show(whole)
  await step(page, 'Charge').click()
  assert.equal(await show(swap(whole, 'payments --> bank[', 'payments --> bank[[')), 'invalid')
  await page.locator('main .relay-stale').waitFor()
  assert.equal(await task(page, 'provider').isVisible(), true)
  assert.deepEqual(await addresses(page), [])
  assert.equal(await show(whole), 'valid')
  assert.deepEqual(await links(page), led)
  assert.equal(await shownStep(page, 1), 'charge')
  await followBoth(page)
})

test('a part of the shop that breaks takes the link off its own task only, until it is repaired', async (t) => {
  const { page, show } = await reading(t)
  await show(whole)
  assert.equal(await show(swap(whole, 'rules[Card rules] --> retries', 'rules[Card rules --> retries')), 'invalid')
  assert.deepEqual(await addresses(page), ['plan: provider -> shop'])
  assert.equal(await words(page, 'provider'), 'Changes Payments and Card provider →')
  assert.doesNotMatch(await words(page, 'retries'), /→/)
  assert.equal(await show(whole), 'valid')
  assert.deepEqual(await links(page), led)
  await followBoth(page)
})

test('a plan that breaks leaves the shop as it was, and leads there again once repaired', async (t) => {
  const { page, show } = await reading(t)
  await show(whole)
  await step(page, 'Charge').click()
  await mark(page)
  const broken = swap(whole, '2027-01-11, 10d', '2027-99-11, 10d')
  assert.equal(await show(broken), 'invalid')
  assert.match(await page.locator('main .relay-stale').innerText(), /Previous version/)
  // The shop moves on under the preview of the old plan.
  assert.deepEqual((await links(page)).filter((link) => link.endsWith('gone')), [])
  assert.deepEqual([await kept(page, 'Online shop'), await shownStep(page, 0)], [true, 'charge'])
  assert.equal(await show(whole), 'valid')
  assert.deepEqual(await links(page), led)
  await followBoth(page)
  assert.equal(await shownStep(page, 1), 'charge')
})

test('the preview of a broken plan has no rows to reach with Tab', async (t) => {
  const { page, show } = await reading(t)
  await show(whole)
  await page.locator('main .relay-row').first().waitFor({ state: 'attached' })
  await show(swap(whole, '2027-01-11, 10d', '2027-99-11, 10d'))
  await page.locator('main .relay-stale').waitFor()
  assert.equal(await page.locator('main .relay-stale .relay-row').count(), 0)
})

test('the preview of a broken shop has no tags left on it', async (t) => {
  const { page, show } = await reading(t)
  await show(whole)
  await follow(page, 'provider')
  await page.locator('main .relay-tag').first().waitFor()
  await show(swap(whole, 'payments --> bank[', 'payments --> bank[['))
  await page.locator('main .relay-stale').waitFor()
  assert.equal(await page.locator('main .relay-tag').count(), 0)
})

test('a shop that gets another name loses its links until the plan uses that name', async (t) => {
  const { page, show } = await reading(t)
  await show(whole)
  const renamed = whole.replaceAll('%%@view shop', '%%@view store')
  assert.equal(await show(renamed), 'invalid')
  assert.deepEqual(await addresses(page), [])
  assert.equal(await show(renamed.replaceAll('shop.', 'store.')), 'valid')
  assert.deepEqual(await links(page), ['plan: provider -> store', 'plan: retries -> store.payments'])
  assert.deepEqual(await follow(page, 'retries'), ['plan', 'store.payments', ''])
  assert.deepEqual(await follow(page, 'provider'), ['plan', 'store', ''])
})

test('a plan that gets another name still leads to its shop', async (t) => {
  const { page, show } = await reading(t)
  await show(whole)
  assert.equal(await show(swap(whole, '%%@view plan', '%%@view january')), 'valid')
  assert.deepEqual(await links(page), ['january: provider -> shop', 'january: retries -> shop.payments'])
  assert.deepEqual(await follow(page, 'retries'), ['january', 'shop.payments', ''])
})

test('two plans that both have a task called provider keep leading each to its own system', async (t) => {
  const { page, show } = await reading(t)
  // One is above everything it leads to, the other below.
  const later = fence(`
gantt
  title Mail move
  dateFormat YYYY-MM-DD
  %%@relay 1
  %%@view later
  %%@changes provider mail.sender
  Move to the new mail provider :provider, 2027-03-01, 5d
`)
  const both = plan + shop + mail + later
  await show(both)
  const edits = [
    ['the first plan', longerPlan(both, 12)],
    ['the second plan', swap(both, '2027-03-01, 5d', '2027-03-01, 8d')],
    ['the shop', otherOrders(both, 'Order desk')],
    ['the mail', swap(both, 'queue[Queue]', 'queue[Outbox]')],
  ]
  for (const [edited, text] of edits) {
    assert.equal(await show(text), 'valid')
    assert.deepEqual(await links(page), ['later: provider -> mail', ...led], 'after an edit of ' + edited)
    assert.deepEqual(await follow(page, 'retries'), ['plan', 'shop.payments', 'mail', 'later', ''])
    // The other plan's task leaves the shop where it is.
    assert.deepEqual(await follow(page, 'provider', 'Mail move'), ['plan', 'shop.payments', 'mail', 'later', ''])
    assert.deepEqual(await follow(page, 'provider'), ['plan', 'shop', 'mail', 'later', ''])
  }
})

test('a render that a newer one replaces, or that is cancelled, leaves working links', async (t) => {
  const { page } = await reading(t)
  const run = (texts, cancel) => page.evaluate(async ([texts, cancel]) => {
    const updates = texts.map((text) => reader.update(text))
    if (cancel) reader.cancelPending()
    return (await Promise.all(updates)).map(said)
  }, [texts, cancel])
  await run([whole])
  // The plan on the page is the one from before the render that never finished.
  assert.deepEqual(await run([longerPlan(whole, 12), otherOrders(whole, 'Order desk')]), ['E_CANCELLED', 'valid'])
  assert.deepEqual(await links(page), led)
  assert.match(await figure(page, 'Online shop').innerText(), /Order desk/)
  await followBoth(page)

  assert.deepEqual(await run([whole], true), ['E_CANCELLED'])
  assert.deepEqual(await links(page), led)
  await followBoth(page)
})

test('a first render that a newer one replaces halfway ends with the links of the newer one', async (t) => {
  const { page } = await reading(t)
  const statuses = await page.evaluate(async ([first, next]) => {
    const { promise, resolve } = Promise.withResolvers()
    const main = document.querySelector('main')
    main.addEventListener('relay-progress', () => resolve(reader.update(next)), { once: true })
    const old = reader.update(first)
    return [said(await promise), said(await old)]
  }, [whole, otherOrders(whole, 'Order desk')])
  assert.deepEqual(statuses, ['valid', 'E_CANCELLED'])
  assert.deepEqual(await links(page), led)
  await followBoth(page)
})

test('two readers whose documents use the same names each lead to their own shop', async (t) => {
  const { page, show } = await reading(t)
  const showSecond = (markdown) => page.evaluate(async (text) => said(await second.update(text)), markdown)
  await show(whole)
  await showSecond(whole)
  await show(otherOrders(whole, 'Order desk'))
  await showSecond(longerPlan(whole, 12))
  await show(longerPlan(otherOrders(whole, 'Order desk'), 14))
  assert.deepEqual([await links(page), await links(page, 'aside')], [led, led])

  const views = () => page.evaluate(() =>
    ['main', 'aside'].map((host) => document.querySelectorAll(host + ' [data-relay-active]')[1].dataset.relayPath))
  await follow(page, 'retries', undefined, 'aside')
  assert.deepEqual(await views(), ['shop', 'shop.payments'])
  await follow(page, 'retries')
  await follow(page, 'provider', undefined, 'aside')
  assert.deepEqual(await views(), ['shop.payments', 'shop'])
})

/** The sections of the plan that are open, and the one that has the focus. */
const sections = (page) => page.evaluate(() => {
  const name = (summary) => summary?.textContent.split(',')[0].trim()
  return {
    open: [...document.querySelectorAll('main .relay-section[open] > summary')].map(name),
    focus: name(document.activeElement.closest('.relay-section > summary')),
  }
})
const left = { open: ['Orders and delivery', 'Launch'], focus: 'Launch' }

test('a first render has links only when its last diagram is there, and keeps the sections and the focus', async (t) => {
  const { page } = await reading(t, { width: 360 })
  const seen = await page.evaluate(async (markdown) => {
    const main = document.querySelector('main')
    const seen = []
    main.addEventListener('relay-progress', () => {
      seen.push(main.querySelectorAll('a[data-relay-to][href]').length)
      if (seen.length > 1) return
      const summaries = [...main.querySelectorAll('.relay-section > summary')]
      const section = (name) => summaries.find((summary) => summary.textContent.trim().startsWith(name))
      section('Payments').click()
      section('Launch').click()
      section('Launch').focus()
    })
    return [said(await reader.update(markdown)), seen]
  }, read('Examples/plan-long'))
  assert.deepEqual(seen, ['valid', [0, 0]])
  assert.deepEqual(await sections(page), left)
  assert.deepEqual(await links(page), [
    'plan: carts -> shop', 'plan: email -> shop', 'plan: provider -> shop',
    'plan: refunds -> shop.orders', 'plan: retries -> shop',
  ])
  assert.deepEqual(await follow(page, 'carts', 'A new shop'), ['plan', 'shop', ''])
})

for (const [change, edit, update] of [
  ['the shop gives a part another name', (text) => swap(text, 'carts[(Carts)]', 'carts[(Baskets)]')],
  ['the theme changes', (text) => text, { theme: 'dark' }],
])
  test(`on a phone the open sections and the focus stay when ${change}`, async (t) => {
    const { page, show } = await reading(t, { width: 360 })
    const long = read('Examples/plan-long')
    await show(long)
    await mark(page)
    const section = (name) => page.locator('main .relay-section > summary').filter({ hasText: name })
    await section('Payments, 6').click()
    await section('Launch, 5').click()
    assert.deepEqual(await sections(page), left)
    await show(edit(long), update)
    assert.equal(await kept(page, 'A new shop'), false)
    assert.deepEqual(await sections(page), left)
  })

test('the focus stays on the task in the text version when the plan is built again for a new name', async (t) => {
  const { page, show } = await reading(t)
  await show(whole)
  await page.locator('main figcaption a[data-task="provider"]').focus()
  await show(swap(whole, 'payments[Payments]', 'payments[Billing]'))
  const focused = await page.evaluate(() => {
    const { dataset, textContent } = document.activeElement
    return [dataset.task, textContent, !!document.activeElement.closest('figcaption')]
  })
  assert.deepEqual(focused, ['provider', 'Changes Billing and Card provider', true])
})

test('the plan a reader used during the first render is still the current diagram after it', async (t) => {
  const { page } = await reading(t)
  const current = await page.evaluate(async (markdown) => {
    const main = document.querySelector('main')
    main.addEventListener('relay-progress', () => {
      main.querySelector('figure[data-type="gantt"] figcaption > strong')?.click()
    })
    await reader.update(markdown)
    const { root, element } = reader.current()
    return [root.path, element.isConnected]
  }, shop + between + plan)
  assert.deepEqual(current, ['plan', true])
  assert.deepEqual(await links(page), led)
})

/** A shop with a story and, inside a part, a plan that leads out to the mail. */
const planned = swap(store, 'bank[Card provider]', 'work[Work under way]').replaceAll('bank', 'work') + fence(`
gantt
  title Work
  dateFormat YYYY-MM-DD
  %%@relay 1
  %%@view shop.work
  %%@changes provider mail.sender
  Move to the new mail provider :provider, 2027-03-01, 5d
`) + mail

test('a story stays at its moment when a plan inside its shop is built again for a new name', async (t) => {
  const { page, show } = await reading(t, { reducedMotion: 'no-preference' })
  await show(planned)
  await step(page, 'Charge').click()
  await page.evaluate(() => reader.current(0).player.seek(700))
  await mark(page)
  await show(swap(planned, 'sender[Email]', 'sender[Courier]'))
  assert.equal(await kept(page, 'Online shop'), false)
  assert.equal(await page.evaluate(() => reader.current(0).player.snapshot().time), 700)
  assert.deepEqual(await links(page), ['shop.work: provider -> mail'])
  await page.getByRole('button', { name: 'Explore Work under way', exact: true }).first().click()
  assert.equal(await words(page, 'provider', 'Work'), 'Changes Courier →')
})

test('a step chosen during the first render stays when its shop gets the links of a plan inside', async (t) => {
  const { page } = await reading(t)
  const status = await page.evaluate(async (markdown) => {
    const main = document.querySelector('main')
    main.addEventListener('relay-progress', () => {
      main.querySelector('.relay-steps [aria-label="Charge"]').click()
    }, { once: true })
    return said(await reader.update(markdown))
  }, planned)
  assert.equal(status, 'valid')
  assert.equal(await shownStep(page, 0), 'charge')
  assert.deepEqual(await links(page), ['shop.work: provider -> mail'])
})

const line = (page) => page.locator('main .relay-visit')
const back = (page) => page.getByRole('button', { name: 'Return to Checkout rebuild', exact: true })
/** The task that has the focus, and whether what has it is on the page and in the drawing. */
const focusedTask = (page) => page.evaluate(() => {
  const active = document.activeElement
  return [active.dataset.task, !!active.closest('main .relay-map')]
})

for (const [edited, text] of [
  ['the plan', longerPlan(whole, 12)],
  ['the words around it', swap(whole, between, 'Look at the shop below.\n\n')],
])
  test(`an open visit survives an edit of ${edited}, and its button returns to the task`, async (t) => {
    const { page, show } = await reading(t)
    await show(whole)
    await follow(page, 'provider')
    await line(page).waitFor()
    await show(text)
    assert.equal(await line(page).count(), 1)
    assert.match(await line(page).innerText(), /Move to the new card provider/)
    await back(page).click()
    await line(page).waitFor({ state: 'detached' })
    assert.deepEqual(await focusedTask(page), ['provider', true])
  })

test('a visit is over when its shop is built again, and the task arrives again', async (t) => {
  const { page, show } = await reading(t)
  await show(whole)
  await follow(page, 'provider')
  await line(page).waitFor()
  await show(otherOrders(whole, 'Order desk'))
  assert.equal(await line(page).count(), 0)
  await followBoth(page)
  assert.equal(await line(page).count(), 1)
})

test('a site that starts each diagram on its own leads from the plan to the shop', async (t) => {
  const { roots } = value(await prepareDocument(whole, { strict: true, instanceId: 'site' }))
  const page = await blank(t)
  await page.route(url + 'site.html', (route) => route.fulfill({
    contentType: 'text/html',
    body: served('<main>' + roots.map(({ html }) => html).join('') + '</main><p role="status">Loading</p>'),
  }))
  await page.goto(url + 'site.html')
  await page.addScriptTag({ content: site })
  await page.waitForFunction(() => document.querySelector('p[role=status]').textContent === '')
  await followBoth(page)
})

/**
 * Opens the packed extension's preview in a real page. VS Code is a stand-in, and the panel's script, page and
 * messages are the extension's own.
 */
async function panel(t, markdown) {
  const origin = 'http://relay-panel.invalid'
  const noop = () => ({ dispose() {} })
  const commands = new Map()
  const changes = []
  const extensionPath = join(dir, 'extension')
  const context = { extensionPath, extensionUri: 'extension', subscriptions: [] }
  // Before the page's own check, because a check that fails skips the rest, and the compiler would never stop.
  t.after(() => {
    for (const item of context.subscriptions.reverse()) item.dispose()
  })
  const page = await blank(t)
  let receive, closed
  const webview = {
    cspSource: origin,
    html: '',
    asWebviewUri: (path) => origin + '/' + path,
    onDidReceiveMessage: (listener) => ((receive = listener), noop()),
    postMessage: (message) => page.evaluate((data) => window.postMessage(data, '*'), message),
  }
  const document = {
    uri: 'file:///plan.md', fileName: 'plan.md', version: 1, isClosed: false, languageId: 'markdown',
    getText: () => markdown, positionAt: (offset) => offset,
  }
  globalThis.relayEditorTest = {
    ColorThemeKind: { Light: 1, HighContrastLight: 4 },
    ViewColumn: { Beside: -2 },
    Uri: { joinPath: (...parts) => parts.join('/') },
    Range: class {},
    CodeActionKind: { QuickFix: 'quickfix' },
    DiagnosticSeverity: { Error: 0, Warning: 1 },
    Diagnostic: class {},
    window: {
      activeTextEditor: { document, selection: { active: 0 } },
      activeColorTheme: { kind: 1 },
      createWebviewPanel: () => ({
        active: false, webview, reveal() {},
        dispose: () => closed(), onDidDispose: (listener) => ((closed = listener), noop()),
      }),
      onDidChangeActiveColorTheme: noop,
      onDidChangeActiveTextEditor: noop,
      showErrorMessage: async (message) => assert.fail(message),
    },
    workspace: {
      textDocuments: [],
      getConfiguration: () => ({ get: (key) => ({ columnWidth: 1088 })[key] }),
      onDidChangeConfiguration: noop,
      onDidChangeTextDocument: (listener) => (changes.push(listener), noop()),
      onDidOpenTextDocument: noop,
      onDidCloseTextDocument: noop,
    },
    languages: {
      createDiagnosticCollection: () => ({ ...noop(), set() {}, clear() {} }),
      registerCodeActionsProvider: noop,
      registerRenameProvider: noop,
    },
    commands: { registerCommand: (name, run) => (commands.set(name, run), noop()) },
  }
  // A fresh copy of the bundle reads this test's stand-in.
  const require = createRequire(import.meta.url)
  const { main } = JSON.parse(readFileSync(join(extensionPath, 'package.json')))
  for (const path of [join(dir, 'node_modules/vscode/index.js'), join(extensionPath, main)])
    delete require.cache[realpathSync(path)]
  require(join(extensionPath, main)).activate(context)
  await commands.get('relay.openSidePreview')()

  await page.exposeFunction('relayPost', (message) => receive(message))
  await page.addInitScript(() => {
    window.acquireVsCodeApi = () => ({ postMessage: (message) => void window.relayPost(message) })
  })
  await page.route(origin + '/**', async (route) => {
    const { pathname } = new URL(route.request().url())
    if (pathname === '/') return route.fulfill({ contentType: 'text/html', body: webview.html })
    return route.fulfill({ path: join(dir, pathname) })
  })
  await page.goto(origin + '/')
  // Its buttons work once every diagram is mounted.
  const mounted = () => page.waitForFunction(() => !document.getElementById('save').disabled)
  await mounted()
  return {
    page,
    /** Changes the text as typing would, and waits until the preview shows `name`. */
    async edit(next, name) {
      markdown = next
      document.version++
      for (const listener of changes) listener({ document, contentChanges: [{}] })
      await page.locator('main figure').getByText(name, { exact: true }).filter({ visible: true }).first().waitFor()
      await mounted()
    },
  }
}

test('in VS Code a task arrives before and after an edit, and history is not touched', { timeout: 45000 }, async (t) => {
  const { page, edit } = await panel(t, whole)
  const history = () => page.evaluate(() => [window.history.length, window.history.state])
  const before = await history()
  await followBoth(page)
  await edit(otherOrders(whole, 'Order desk'), 'Order desk')
  assert.deepEqual(await links(page), led)
  await followBoth(page)
  assert.deepEqual(await history(), before)
})

test('in VS Code the button returns to the task without touching history', { timeout: 45000 }, async (t) => {
  const { page } = await panel(t, whole)
  const history = () => page.evaluate(() => [window.history.length, window.history.state])
  const before = await history()
  await follow(page, 'provider')
  await back(page).click()
  await line(page).waitFor({ state: 'detached' })
  assert.deepEqual(await focusedTask(page), ['provider', true])
  assert.deepEqual(await history(), before)
})

test('in VS Code an edit clears the line and the tags', { timeout: 45000 }, async (t) => {
  const { page, edit } = await panel(t, whole)
  await follow(page, 'provider')
  await line(page).waitFor()
  assert.equal(await page.locator('main .relay-tag').count(), 2)
  await edit(longerPlan(whole, 12) + 'More words.\n', 'Orders')
  await page.getByText('More words.', { exact: true }).waitFor()
  assert.deepEqual([await line(page).count(), await page.locator('main .relay-tag').count()], [0, 0])
})
