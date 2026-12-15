/** Exercise real document replacement and separate native from simulated visibility. */
import assert from 'node:assert/strict'
import { stage } from '../test/stage.mjs'
import { write } from './report.mjs'

async function background(context, page) {
  await page.evaluate(() => {
    window.changes = []
    document.addEventListener('visibilitychange', (e) =>
      changes.push({ hidden: document.hidden, trusted: e.isTrusted }),
    )
  })
  await page.locator('#play').click()
  await page.locator('[data-packet]').first().waitFor()
  const tab = await context.newPage()
  await tab.bringToFront()
  const hidden = await page.evaluate(() => document.hidden)
  if (!hidden)
    await page.evaluate(() => {
      Object.defineProperty(document, 'hidden', { configurable: true, value: true })
      document.dispatchEvent(new Event('visibilitychange'))
      delete document.hidden
    })
  const paused = await page.locator('#time').inputValue()
  await page.bringToFront()
  await page.evaluate(() => new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve))))
  assert.equal(await page.locator('#time').inputValue(), paused)
  assert.equal(await page.locator('#play').innerText(), 'Continue')
  await tab.close()
  return { nativeHidden: hidden, paused, changes: await page.evaluate(() => window.changes) }
}

async function stale(page) {
  const response = Promise.withResolvers(),
    release = Promise.withResolvers()
  const handler = async (route) => {
    const result = await route.fetch()
    response.resolve()
    await release.promise
    await route.fulfill({ response: result })
  }
  await page.route('**/render', handler, { times: 1 })
  const timeout = setTimeout(() => response.reject(new Error('No platform response')), 5000)
  try {
    await page.locator('[data-example=platform]').click()
    await response.promise
    await page.locator('[data-example=foreman]').click()
    await page.locator('[data-node=commands]').waitFor()
  } finally {
    clearTimeout(timeout)
    release.resolve()
  }
  await page.unrouteAll({ behavior: 'wait' })
  const result = await page.locator('#drawing [data-node]').evaluateAll((els) => els.map((el) => el.dataset.node))
  assert.deepEqual(result.toSorted(), ['board', 'checks', 'commands', 'consoleJob', 'lead'])
  return result
}

async function guard(page) {
  const sample = await page.evaluate(async () => {
    const { playback } = await import('/clock.mjs')
    const response = await fetch('/render', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ source: document.getElementById('source').value }),
    })
    const story = (await response.json()).roots[0].views[0].story
    const times = []
    const clock = playback(story, (frame) => times.push(frame.t))
    clock.play()
    await new Promise((resolve) => requestAnimationFrame(resolve))
    const start = performance.now()
    while (performance.now() - start < 250) {
      /* Deliberately stall the main thread. */
    }
    await new Promise((resolve) => requestAnimationFrame(resolve))
    clock.destroy()
    const prior = clock.snapshot()
    clock.seek(6400)
    clock.play()
    await new Promise((resolve) => requestAnimationFrame(resolve))
    return { times, prior, after: clock.snapshot() }
  })
  assert.deepEqual(sample.times.map(Math.round), [
    7800,
    0,
    Math.round(sample.prior.time) - 100,
    Math.round(sample.prior.time),
  ])
  assert.deepEqual(sample.prior, sample.after)
  return sample
}

const env = await stage()
try {
  const context = await env.browser.newContext()
  const page = await context.newPage()
  page.setDefaultTimeout(8000)
  await page.goto(env.url + '/#shop')
  const visibility = await background(context, page)
  const replacement = await stale(page)
  const destroyed = await guard(page)
  write('lifecycle', { chromium: env.browser.version(), visibility, replacement, destroyed })
} finally {
  await env.close()
}
