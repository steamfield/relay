/** Drive the preview through its real HTTP, compilation, worker and SVG boundaries. */
import test, { before, after } from 'node:test'
import assert from 'node:assert/strict'
import { stage, visit } from './stage.mjs'
import { manualFrames, seek } from '../../poc/test/frames.mjs'
import { examples } from '../examples.mjs'
let env
before(async () => {
  env = await stage()
})
after(() => env.close())
const time = (scope) => scope.locator('#time').inputValue()
const node = (scope, id) => scope.locator('[data-node="' + id + '"]')
const state = (scope, id) => node(scope, id).getAttribute('data-state')
const frames = (advance, ms) => advance(...Array(Math.floor(ms / 100)).fill(100), ms % 100)
const contents = (page) => page.locator('relay-figure').evaluateAll((els) => els.map((el) => el.dataset.path))

test('siblings, ancestors, nested playback and two same-name systems keep separate cursors', async (t) => {
  const page = await visit(env, t, 'duo')
  const [first, second] = await page.locator('relay-figure').all()
  const advance = await manualFrames(page)
  await first.locator('#play').click()
  await frames(advance, 350)
  await node(first, 'payments').click()
  await node(first, 'retry').click()
  await first.locator('#play').click()
  await frames(advance, 9000)
  assert.equal(await state(first, 'worker'), 'running')
  assert.equal(await time(second), '3900')
  await first.locator('#explore').click()
  await first.locator('[data-go="shop.orders"]').click()
  assert.deepEqual(await contents(page), ['shop.orders', 'shop'])
  await first.locator('#back').click()
  assert.deepEqual(await contents(page), ['shop.payments.retry', 'shop'])
  await first.locator('#crumbs button').first().click()
  assert.equal(await time(first), '350')
  assert.equal(await first.locator('#play').innerText(), 'Continue')
  await first.locator('#play').click()
  await frames(advance, 349)
  assert.equal(await state(first, 'payments'), 'idle')
  await advance(1)
  assert.equal(await state(first, 'payments'), 'running')
  assert.equal(await time(second), '3900')
})
test('hidden parents settle when motion changes, and Back retains the reading pause', async (t) => {
  const page = await visit(env, t, 'shop', 360)
  await seek(page, 350)
  await node(page, 'payments').press('Enter')
  for (const reducedMotion of ['reduce', 'no-preference']) {
    await page.emulateMedia({ reducedMotion })
    await page.evaluate(() => new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done))))
  }
  await page.locator('#back').click()
  assert.equal(await time(page), '700')
  const advance = await manualFrames(page)
  await page.locator('#play').click()
  await frames(advance, 2499)
  assert.deepEqual(await page.locator('[data-packet]').allTextContents(), [])
  await advance(1)
  assert.equal(await page.locator('[data-packet]').getAttribute('data-packet'), 'payments>bank')
  await frames(advance, 700)
  assert.equal(await state(page, 'payments'), 'waiting')
  await page.locator('#steps button').filter({ hasText: 'Paid' }).click()
  await frames(advance, 2100)
  assert.equal(await time(page), '8500')
  await page.locator('#play').click()
  await frames(advance, 1500)
  assert.equal(await page.locator('#play').innerText(), 'Replay')
})
test('ownership survives completion and clears at release, reflow needs no server', async (t) => {
  const page = await visit(env, t, 'rr')
  assert.equal(await state(page, 'linux'), 'done')
  const lock = () => node(page, 'linux').locator('.ownership').textContent()
  assert.match(await lock(), /Locked by Agent 1/)
  await seek(page, 350)
  await page.context().setOffline(true)
  await page.setViewportSize({ width: 360, height: 640 })
  await page.locator('relay-figure[data-width="328"]').waitFor()
  assert.equal(await time(page), '350')
  assert.deepEqual(
    await page.locator('[data-packet]').evaluateAll((els) => els.map((el) => el.dataset.packet).sort()),
    ['one>linux', 'one>mini', 'one>spare'],
  )
  await seek(page, 7700)
  assert.equal(await lock(), 'Free')
  assert.equal(await state(page, 'two'), 'waiting')
  await seek(page, 14800)
  assert.equal(await state(page, 'three'), 'waiting')
  assert.equal(
    await page.locator('[data-route="three>mini"]').evaluate((el) => el.classList.contains('blocked')),
    true,
  )
  await seek(page, 15500)
  assert.match(await lock(), /Agent 3/)
})
test('a damaged child isolates its descendants, repair restores them and leaves markup inert', async (t) => {
  const page = await visit(env, t, 'combined')
  const broken = examples.combined.replace('api[Charge API]', 'api[Charge API')
  await page.locator('#source').fill(broken)
  await page.locator('#render').click()
  await page.locator('#failure').waitFor()
  await page.locator('#drawing svg').first().waitFor()
  assert.deepEqual(await contents(page), ['shop', 'shop'])
  const first = page.locator('relay-figure').first()
  assert.equal(await node(first, 'payments').getAttribute('role'), null)
  assert.equal(await node(first, 'orders').getAttribute('role'), 'button')
  await page.locator('#source').fill(examples.shop + '\n<img src=x onerror=alert(1)>')
  await page.locator('#source').press('Control+Enter')
  await node(first, 'payments').click()
  assert.deepEqual(await contents(page), ['shop.payments'])
  assert.equal(await page.locator('img').count(), 0)
})

test('a tree jump interrupted before entry settles skips the transient visit', async (t) => {
  const page = await visit(env, t, 'shop')
  await page.locator('relay-figure').evaluate((host) => {
    const root = host.shadowRoot
    root.querySelector('[data-node=payments]').dispatchEvent(new MouseEvent('click'))
    root.querySelector('#explore').click()
    root.querySelector('[data-go="shop.orders"]').click()
  })
  assert.deepEqual(await contents(page), ['shop.orders'])
  await page.locator('#back').click()
  assert.deepEqual(await contents(page), ['shop'])
  assert.equal(await page.locator('#play').innerText(), 'Play from start')
  assert.equal(
    await page.locator('relay-figure').evaluate((host) => host.shadowRoot.activeElement?.dataset.node),
    'payments',
  )
})

test('the overview and its two interiors can be explored without controls or a clock', async (t) => {
  const page = await visit(env, t, 'platform')
  assert.deepEqual(await page.locator('.heavy').evaluateAll((els) => els.map((el) => el.dataset.route).sort()), [
    'cdn>gateway',
    'gateway>orders',
    'mobile>cdn',
    'orders>db',
    'orders>events',
    'web>cdn',
  ])
  await node(page, 'orders').press('Enter')
  assert.deepEqual(await contents(page), ['shop.orders'])
  assert.deepEqual(await page.locator('.outside').evaluateAll((els) => els.map((el) => el.dataset.node).sort()), [
    'db',
    'events',
    'gateway',
    'payments',
  ])
  await node(page, 'payclient').press('Space')
  assert.deepEqual(await contents(page), ['shop.orders.payclient'])
  assert.deepEqual(await page.locator('.outside').evaluateAll((els) => els.map((el) => el.dataset.node).sort()), [
    'http',
    'payments',
  ])
  assert.equal(await page.locator('#player').isVisible(), false)
  await page.locator('#crumbs button').first().click()
  assert.equal(await page.locator('#back').isVisible(), false)
})

test('a submission invalidated during layout cannot publish a stale diagram', async (t) => {
  const page = await visit(env, t, 'foreman')
  const held = Promise.withResolvers()
  await page.route(
    '**/layout-worker.mjs',
    async (route) => {
      await held.promise
      await route.continue()
    },
    { times: 1 },
  )
  try {
    const pending = page.waitForRequest('**/layout-worker.mjs')
    await page.locator('[data-example=platform]').click()
    await pending
    await page.locator('#source').fill(examples.checkout)
    await page.locator('#render').click()
  } finally {
    held.resolve()
  }
  await node(page, 'api').waitFor()
  assert.deepEqual(await page.locator('[data-node]').evaluateAll((ns) => ns.map((n) => n.dataset.node)), [
    'app',
    'api',
    'jobs',
  ])
})

test('a tall story keeps its transport in reach and shows offscreen facts on a phone', async (t) => {
  const page = await visit(env, t, 'billing')
  assert.equal(await page.locator('#play').evaluate((el) => el.getBoundingClientRect().bottom < innerHeight), true)
  await page.setViewportSize({ width: 360, height: 640 })
  await page.locator('relay-figure[data-width="328"]').waitFor()
  const snapshot = page.locator('#snapshot')
  assert.match(await snapshot.innerText(), /Archive.*Stored/i)
  assert.match(await snapshot.innerText(), /Audit service/)
  const advance = await manualFrames(page)
  await page.locator('#steps button').last().click()
  await frames(advance, 1400)
  assert.equal(await state(page, 'audit'), 'done')
  assert.doesNotMatch(await snapshot.innerText(), /Audit service.*waiting/i)
})

test('group entry is operable and unrelated child ids do not collide with control names', async (t) => {
  const page = await visit(env, t, 'shop')
  const source = [
    '```mermaid',
    'flowchart LR',
    'subgraph explore[System]',
    'heading[App]',
    'end',
    'heading --> db[Store]',
    '%%@relay 1',
    '%%@view overview "Overview"',
    '```',
    '',
    '```mermaid',
    'flowchart LR',
    'a[Writer] --> db[Store]',
    '%%@relay 1',
    '%%@view overview.explore',
    '```',
  ].join('\n')
  await page.locator('#source').fill(source)
  await page.locator('#render').click()
  await page.locator('[data-group=explore]').press('Enter')
  assert.deepEqual(await contents(page), ['overview.explore'])
  await page.locator('#back').click()
  assert.equal(
    await page.locator('relay-figure').evaluate((host) => host.shadowRoot.activeElement?.dataset.group),
    'explore',
  )
})

test('ownership changes do not move the phone drawing or leave the lock icon behind', async (t) => {
  const page = await visit(env, t, 'rr', 360)
  const top = () => page.locator('#drawing').evaluate((el) => el.getBoundingClientRect().top + scrollY)
  const initial = await top()
  for (const [ms, lock] of [
    [350, false],
    [3200, true],
    [7700, false],
    [14800, false],
    [15500, true],
    [18000, true],
  ]) {
    await seek(page, ms)
    assert.equal(await top(), initial)
    assert.equal(await node(page, 'linux').locator('.lock').isVisible(), lock)
  }
})

test('the phone map starts at the entry points and pans independently from its outline', async (t) => {
  const page = await visit(env, t, 'platform', 320)
  const map = page.locator('#drawing')
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth), 320)
  for (const id of ['mobile', 'web']) {
    const box = await node(page, id).boundingBox()
    assert.ok(box.x >= 16 && box.x + box.width <= 304, JSON.stringify(box))
  }
  await map.focus()
  await map.press('Home')
  await page.locator('#explore').click()
  await page.locator('[data-go="shop.orders"]').click()
  assert.equal(await map.evaluate((el) => el.scrollWidth), 288)
  assert.equal(await page.locator('#back').isVisible(), true)
})
