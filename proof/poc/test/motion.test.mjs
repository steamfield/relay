/** Reader-visible motion, exact stopping points and stable layout through real story changes. */
import test, { before, after } from 'node:test'
import assert from 'node:assert/strict'
import { stage, manualFrames, seek, choose } from './stage.mjs'

let env
before(async () => {
  env = await stage()
})
after(() => env.close())

async function reader(t, width = 1120) {
  const page = await env.browser.newPage({ viewport: { width, height: width === 360 ? 640 : 800 } })
  t.after(() => page.close())
  page.setDefaultTimeout(3500)
  await page.goto(env.url)
  await page.waitForSelector('[data-node]')
  return page
}

for (const width of [360, 1120])
  test(
    'changing caption, timer and delivery count keeps the drawing and controls anchored at ' + width,
    async (t) => {
      const page = await reader(t, width)
      const positions = () =>
        page.evaluate(() =>
          ['drawing', 'play', 'time', 'steps'].map((id) => {
            const { x, y, width, height } = document.getElementById(id).getBoundingClientRect()
            return [id, x, y, width, height]
          }),
        )
      const baseline = await positions()
      for (const ms of [0, 3550, 3900, 7100, 10900, 11600, 12300]) {
        await seek(page, ms)
        assert.deepEqual(await positions(), baseline)
      }
    },
  )

test('a trace grows behind each packet, including reverse travel, and disappears on delivery', async (t) => {
  const page = await reader(t)
  for (const [ms, id, fraction, reverse] of [
    [175, 'lead>board', 0.25, false],
    [3550, 'board>consoleJob', 0.5, false],
    [6575, 'board>commands', 0.25, true],
  ]) {
    await seek(page, ms)
    const visible = await page.locator('[data-route="' + id + '"]').evaluate((group) => {
      const path = group.querySelector('.wire')
      const trace = group.querySelector('.trace')
      const dot = group.querySelector('[data-packet]')
      if (!trace || !dot) return null
      const length = path.getTotalLength()
      const traveled = parseFloat(getComputedStyle(trace).strokeDasharray) / length
      const start = -parseFloat(getComputedStyle(trace).strokeDashoffset) / length
      const tip = path.getPointAtLength((start > 0 ? start : traveled) * length)
      return {
        fraction: +traveled.toFixed(3),
        reverse: start > 0,
        attached: Math.hypot(tip.x - dot.cx.baseVal.value, tip.y - dot.cy.baseVal.value) < 0.1,
        colored: getComputedStyle(trace).stroke !== getComputedStyle(path).stroke,
      }
    })
    assert.deepEqual(visible, { fraction, reverse, attached: true, colored: true })
  }
  await seek(page, 7800)
  assert.deepEqual(await page.locator('[data-packet],.trace,.arrival').allTextContents(), [])
})

test('delivery settles on the story clock and freezes exactly through pause and Back', async (t) => {
  const page = await reader(t)
  await choose(page, 'shop')
  const advance = await manualFrames(page)
  await page.locator('#play').click()
  await advance(100, 100, 100, 100, 100, 100, 100, 50)
  const cue = () =>
    page
      .locator('.arrival')
      .evaluateAll((rings) =>
        rings.map((r) => [r.parentElement.dataset.route, r.getAttribute('r'), r.getAttribute('opacity')]),
      )
  const first = await cue()
  assert.equal(first[0]?.[0], 'orders>payments')
  await page.locator('#play').click()
  await advance(100, 100, 100)
  assert.deepEqual(await cue(), first)
  await page.locator('[data-node=payments]').click()
  await page.locator('#back').click()
  assert.deepEqual(await cue(), first)
  await page.locator('#play').click()
  await advance(100)
  const next = await cue()
  assert.ok(+next[0][1] > +first[0][1] && +next[0][2] < +first[0][2])
  await advance(100, 100)
  assert.deepEqual(await cue(), [])
  await seek(page, 700)
  assert.deepEqual(await cue(), [])
})

test('reduced motion settles a live exchange, retains step access and never restarts on its own', async (t) => {
  const page = await reader(t)
  const advance = await manualFrames(page)
  await page.locator('#play').click()
  await advance(100, 100)
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await page.locator('#play').waitFor({ state: 'hidden' })
  assert.equal(await page.locator('#time').inputValue(), '700')
  assert.equal(await page.locator('#time').isVisible(), false)
  assert.deepEqual(await advance(null, 100), [0, 0])
  assert.equal(await page.locator('#steps [aria-current=step]').innerText(), 'Start')
  await page.getByRole('button', { name: /Held/ }).click()
  assert.equal(await page.locator('#time').inputValue(), '7800')
  assert.deepEqual(await page.locator('[data-packet],.trace,.arrival').allTextContents(), [])
  await page.emulateMedia({ reducedMotion: 'no-preference' })
  await page.locator('#play').waitFor()
  assert.equal(await page.locator('#play').innerText(), 'Continue')
  assert.deepEqual(await advance(null, 100), [0, 0])
})

test('the narrow delivery strip groups simultaneous sends and keeps each distinct recipient', async (t) => {
  const page = await reader(t, 360)
  await seek(page, 3550)
  const deliveries = page.locator('#messages button:visible')
  assert.deepEqual(await deliveries.allTextContents(), [
    'Foreman daemon → site-console, site-commands, site-e2e · Sending',
  ])
  await deliveries.first().click()
  assert.equal(await page.locator('#time').inputValue(), '3900')
  assert.deepEqual(await deliveries.allTextContents(), [
    'Foreman daemon → site-console, site-commands, site-e2e · Delivered',
  ])
})
