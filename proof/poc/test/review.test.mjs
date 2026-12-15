/** Cases from the motion review, exercised with the preview's public controls. */
import test, { after, before } from 'node:test'
import assert from 'node:assert/strict'
import { stage, choose, seek } from './stage.mjs'
import { examples } from '../examples.mjs'

let env
before(async () => {
  env = await stage()
})
after(() => env.close())

async function preview(t, width = 360) {
  const page = await env.browser.newPage({ viewport: { width, height: 640 } })
  page.setDefaultTimeout(2200)
  t.after(() => page.close())
  await page.goto(env.url)
  await page.locator('#drawing svg').waitFor()
  return page
}

test('the phone strip distinguishes receipt at the board from receipt at the worker', async (t) => {
  const page = await preview(t)
  await page.locator('#steps button').filter({ hasText: 'Resume' }).click()
  const actions = page.locator('#messages button')
  await actions.first().click()
  const read = () =>
    actions.last().evaluate((button) => ({
      text: button.innerText.replace(/\s+/g, ' '),
      visible: button.getBoundingClientRect().bottom <= innerHeight,
    }))
  assert.deepEqual(await read(), {
    text: 'Foreman daemon → site-commands · Resume In transit · site-commands waiting',
    visible: true,
  })
  await actions.last().click()
  assert.deepEqual(await read(), {
    text: 'Foreman daemon → site-commands · Resume Delivered · site-commands running',
    visible: true,
  })
})

test('widening the preview after a narrow layout failure restores the submitted diagram', async (t) => {
  const page = await preview(t, 1120)
  const label = 'W'.repeat(20)
  const text = examples.plain.replace('board --> checks', 'board -->|' + label + '| checks')
  await page.locator('#source').fill(text)
  await page.locator('#render').click()
  await page.getByText(label, { exact: true }).waitFor()
  await page.locator('#phone').click()
  await page.locator('#failure').waitFor()
  await page.locator('#desktop').click()
  await page.getByText(label, { exact: true }).waitFor()
  assert.equal(await page.locator('#source').inputValue(), text)
  assert.equal(await page.locator('#failure').isVisible(), false)
})

test('keyboard rendering and reduced motion each move focus to visible content', async (t) => {
  const page = await preview(t)
  await page.locator('#edit').click()
  await page.locator('#source').press('Control+Enter')
  await page.locator('#drawing svg').waitFor()
  assert.equal(await page.evaluate(() => document.activeElement.id), 'preview')
  await page.locator('#play').focus()
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await page.locator('#play').waitFor({ state: 'hidden' })
  assert.deepEqual(
    await page.evaluate(() => {
      const active = document.activeElement,
        bounds = active.getBoundingClientRect()
      return [active.innerText, bounds.top >= 0 && bounds.bottom <= innerHeight]
    }),
    ['Held', true],
  )
})

test('reducing motion inside a static view settles the paused parent even after restoring motion', async (t) => {
  const page = await preview(t, 1120)
  await choose(page, 'shop')
  await seek(page, 350)
  await page.locator('[data-node=payments]').click()
  for (const reducedMotion of ['reduce', 'no-preference']) {
    await page.emulateMedia({ reducedMotion })
    await page.evaluate(
      () => new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve))),
    )
  }
  await page.locator('#back').click()
  assert.equal(await page.locator('#time').inputValue(), '700')
  assert.equal(await page.locator('#play').innerText(), 'Continue')
  assert.equal(await page.locator('[data-node=payments]').getAttribute('data-state'), 'running')
})

test('reduced motion preserves an inspected intermediate delivery on Back and reflow', async (t) => {
  const page = await preview(t, 1120)
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await page.locator('#play').waitFor({ state: 'hidden' })
  await choose(page, 'shop')
  await page.locator('#steps button').filter({ hasText: 'Paid' }).click()
  await page.locator('#messages button').first().click()
  await page.locator('[data-node=payments]').click()
  await page.locator('#back').click()
  async function state(node) {
    return [
      await page.locator('#time').inputValue(),
      await page.locator('[data-node=' + node + ']').getAttribute('data-state'),
    ]
  }
  assert.deepEqual(await state('orders'), ['7100', 'waiting'])
  await choose(page, 'foreman')
  await page.locator('#steps button').filter({ hasText: 'Resume' }).click()
  await page.locator('#messages button').first().click()
  await page.locator('#phone').click()
  await page.locator('#drawing svg').waitFor()
  assert.deepEqual(await state('commands'), ['11600', 'waiting'])
})

test('Shop names the reply on the reversed link, then restores the original label', async (t) => {
  const page = await preview(t, 1120)
  await choose(page, 'shop')
  const route = page.locator('[data-route="orders>payments"]')
  for (const [ms, label] of [
    [400, 'Charge'],
    [8100, 'Paid'],
    [8500, 'Paid'],
    [3900, 'Charge'],
  ]) {
    await seek(page, ms)
    assert.equal(await route.textContent(), label)
  }
})
