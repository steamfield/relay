import test, { before, after } from 'node:test'
import assert from 'node:assert/strict'
import { stage, visit } from './stage.mjs'
import { manualFrames, seek } from '../../poc/test/frames.mjs'

let env
before(async () => {
  env = await stage()
})
after(() => env.close())

const step = (page, name) => page.locator('#steps button').filter({ hasText: name })
const frames = (advance, ms) => advance(...Array(Math.floor(ms / 100)).fill(100), ms % 100)
const status = (page) =>
  page.locator('relay-figure').evaluate((host) => {
    const root = host.shadowRoot
    const get = (s) => root.querySelector(s)
    return [
      Number(get('#time').value),
      get('#play').innerText,
      get('#steps [aria-current]').textContent,
      get('[data-packet]')?.dataset.packet ?? null,
      get('[data-node=orders]').dataset.state,
    ]
  })

test('play just Paid, replay it, interrupt it, and Continue into the next step', async (t) => {
  const page = await visit(env, t, 'shop')
  const advance = await manualFrames(page)
  const paid = step(page, 'Paid')
  await paid.press('Enter')
  assert.deepEqual(await status(page), [6400, 'Pause', 'Paid', 'payments>bank', 'waiting'])
  await frames(advance, 1400)
  assert.deepEqual(await status(page), [7800, 'Pause', 'Paid', 'orders>payments', 'waiting'])
  await frames(advance, 695)
  await advance(40)
  assert.deepEqual(await status(page), [8500, 'Continue', 'Paid', null, 'done'])
  await frames(advance, 3000)
  assert.deepEqual(await status(page), [8500, 'Continue', 'Paid', null, 'done'])
  assert.equal(await page.locator('.arrival').count(), 0)
  await paid.press('Space')
  await frames(advance, 325)
  assert.deepEqual(await status(page), [6725, 'Pause', 'Paid', 'payments>bank', 'waiting'])
  await step(page, 'Charge').click()
  await frames(advance, 1000)
  assert.deepEqual(await status(page), [700, 'Continue', 'Charge', null, 'running'])
  await page.locator('#play').click()
  await frames(advance, 2500)
  assert.deepEqual(await status(page), [3200, 'Pause', 'Pending', 'payments>bank', 'running'])
})

test('scrub, delivery inspection and live reduced motion cancel a selected run', async (t) => {
  const page = await visit(env, t, 'shop')
  const advance = await manualFrames(page)
  await step(page, 'Paid').click()
  await frames(advance, 830)
  assert.deepEqual(await status(page), [7230, 'Pause', 'Paid', 'payments>bank', 'waiting'])
  await page.locator('#messages button').first().click()
  await frames(advance, 1200)
  assert.deepEqual(await status(page), [7100, 'Continue', 'Paid', 'payments>bank', 'waiting'])
  await step(page, 'Charge').click()
  await seek(page, 350)
  await frames(advance, 1000)
  assert.deepEqual(await status(page), [350, 'Continue', 'Charge', 'orders>payments', 'idle'])
  await step(page, 'Paid').click()
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await page.locator('#play').waitFor({ state: 'hidden' })
  assert.equal(await page.locator('#time').inputValue(), '8500')
  await step(page, 'Charge').click()
  await page.emulateMedia({ reducedMotion: 'no-preference' })
  await page.locator('#play').waitFor()
  await frames(advance, 1000)
  assert.deepEqual(await status(page), [700, 'Continue', 'Charge', null, 'running'])
})

// Freeze real browser animations so the origin and destination can be checked without timeouts.
async function zoom(page, selector) {
  return page.locator('relay-figure').evaluate((host, selector) => {
    const root = host.shadowRoot
    const rect = (el) => {
      const { x, y, width, height } = el.getBoundingClientRect()
      return [x, y, width, height].map(Math.round)
    }
    const back = selector === '#back'
    const part = () => rect(root.querySelector('[data-node=payments] .face'))
    const canvas = () => rect(root.querySelector('#drawing'))
    const before = canvas()
    const source = !back && part()
    root.querySelector(selector).dispatchEvent(new MouseEvent('click', { bubbles: true }))
    const after = canvas()
    const [x, y, w, h] = back ? part() : source
    const parent = back ? after : before
    const child = back ? before : after
    const map = root.querySelector('.zoom-parent')
    const interior = root.querySelector('.zoom-content')
    const focus = [x + w / 2 - parent[0], y + h / 2 - parent[1]]
    const animations = root.getAnimations()
    const frames = [0, 0.42, 1].map((fraction) => {
      for (const animation of animations) {
        animation.pause()
        animation.currentTime = animation.effect.getTiming().duration * fraction
      }
      const scale = map.getBoundingClientRect().width / parent[2]
      const { left, top } = map.getBoundingClientRect()
      return {
        scale,
        parent: rect(map),
        child: rect(interior),
        center: [left + focus[0] * scale, top + focus[1] * scale],
      }
    })
    for (const active of animations) active.finish()
    return { parent, child, frames: back ? frames.reverse() : frames }
  }, selector)
}

for (const width of [1120, 360]) {
  test('the whole map zooms through Payments and returns to its original bounds at ' + width, async (t) => {
    const page = await visit(env, t, 'shop', width)
    await seek(page, 350)
    await page.locator('[data-node=payments]').scrollIntoViewIfNeeded()
    for (const target of ['[data-node=payments]', '#back']) {
      const { parent, child, frames } = await zoom(page, target)
      assert.deepEqual(frames[0].parent, parent)
      assert.deepEqual(frames[2].child, child)
      assert.ok(frames[1].scale > 1.35 && frames[2].scale > frames[1].scale && frames[2].scale >= 3)
      const [x, y, w, h] = child
      assert.ok(Math.abs(frames[2].center[0] - x - w / 2) < 5)
      assert.ok(Math.abs(frames[2].center[1] - y - h / 2) < 5)
      await page.locator('.zoom-stage').waitFor({ state: 'detached' })
      assert.equal(await page.evaluate(() => document.documentElement.scrollWidth), width)
    }
    assert.deepEqual(await status(page), [350, 'Continue', 'Charge', 'orders>payments', 'idle'])
    await page.emulateMedia({ reducedMotion: 'reduce' })
    await page.locator('#play').waitFor({ state: 'hidden' })
    await page.locator('[data-node=payments]').press('Enter')
    assert.deepEqual(
      await page
        .locator('relay-figure')
        .evaluate((host) => [
          host.dataset.path,
          host.shadowRoot.getAnimations().length,
          host.shadowRoot.activeElement.id,
        ]),
      ['shop.payments', 0, 'crumbs'],
    )
  })
}

test('the moving map clears the path and a live preference change removes the transition', async (t) => {
  const page = await visit(env, t, 'shop', 360)
  await page.locator('[data-node=payments]').scrollIntoViewIfNeeded()
  const geometry = await page.locator('relay-figure').evaluate((host) => {
    const root = host.shadowRoot
    root.querySelector('[data-node=payments]').dispatchEvent(new MouseEvent('click'))
    const stage = root.querySelector('.zoom-stage')
    const path = root.querySelector('#path')
    return [
      stage.getBoundingClientRect().top >= path.getBoundingClientRect().bottom,
      stage.inert,
      stage.getAttribute('aria-hidden'),
    ]
  })
  assert.deepEqual(geometry, [true, true, 'true'])
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await page.locator('.zoom-stage').waitFor({ state: 'detached' })
  assert.deepEqual(
    await page
      .locator('relay-figure')
      .evaluate((host) => [
        host.shadowRoot.querySelector('#announce').textContent,
        host.shadowRoot.getAnimations().length,
      ]),
    ['Payments inside Shop', 0],
  )
})

test('a state-only step emphasizes the changed status without inventing a transfer', async (t) => {
  const page = await visit(env, t, 'rr')
  const advance = await manualFrames(page)
  await step(page, 'Release').click()
  const state = () =>
    page.locator('relay-figure').evaluate((host) => {
      const root = host.shadowRoot
      const get = (s) => root.querySelector(s)
      return [
        get('#time').value,
        get('#play').innerText,
        get('[data-node=linux] .ownership').textContent,
        !!get('[data-packet]'),
        !!get('[data-node=linux] .status path').style.scale,
      ]
    })
  assert.deepEqual(await state(), ['7700', 'Continue', 'Free', false, true])
  await frames(advance, 500)
  assert.deepEqual(await state(), ['7700', 'Continue', 'Free', false, false])
})

test('a rapid sibling jump clears the old zoom before painting, and Back skips that entrance', async (t) => {
  const page = await visit(env, t, 'shop')
  const result = await page.locator('relay-figure').evaluate((host) => {
    const root = host.shadowRoot
    const go = (s) => root.querySelector(s).dispatchEvent(new MouseEvent('click', { bubbles: true }))
    go('[data-node=payments]')
    go('#explore')
    go('[data-go="shop.orders"]')
    return [
      host.dataset.path,
      root.querySelector('.zoom-stage') === null,
      root.querySelector('#back').ariaLabel,
    ]
  })
  assert.deepEqual(result, ['shop.orders', true, 'Back to Shop'])
  await page.locator('#back').click()
  assert.equal(await page.locator('relay-figure').getAttribute('data-path'), 'shop')
})

test('a panned phone map returns to its position after two levels of exploration', async (t) => {
  const page = await visit(env, t, 'platform', 360)
  const map = page.locator('#drawing')
  const offsets = () => map.evaluate((el) => [el.scrollLeft, el.scrollTop])
  const start = await map.evaluate(
    (el) => el.querySelector('svg').getBoundingClientRect().top - el.getBoundingClientRect().top,
  )
  assert.ok(start >= 0 && start < 10, 'the scrollable drawing must start at the top')
  await map.evaluate((el) => el.scrollTo(215, 340))
  const before = await offsets()
  for (const selector of ['[data-node=orders]', '[data-node=payclient]', '#back', '#back']) {
    await page.locator(selector).click()
    await page.locator('.zoom-stage').waitFor({ state: 'detached' })
  }
  assert.deepEqual(await offsets(), before)
  assert.equal(await page.locator('relay-figure').getAttribute('data-path'), 'shop')
})
