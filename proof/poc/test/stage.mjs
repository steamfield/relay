/** Exercise the same HTTP boundary as a local user on a fresh port. */
import { chromium } from 'playwright-core'
import { once } from 'node:events'
import { preview } from '../server.mjs'

/** Start an isolated preview. Caller closes the server and browser together. */
export async function stage() {
  const browser = await chromium.launch()
  const server = preview().listen(0, '127.0.0.1')
  await once(server, 'listening')
  const url = 'http://127.0.0.1:' + server.address().port
  return {
    browser,
    url,
    async close() {
      await browser.close()
      await new Promise((resolve) => server.close(resolve))
    },
  }
}

/** Choose a source and wait until its own poster is visible. */
export async function choose(page, name) {
  const ready = page.waitForResponse((response) => response.url().endsWith('/render'))
  await page.locator('[data-example="' + name + '"]').click()
  await ready
  await page.locator('#drawing svg').waitFor()
}

/** Drag the real HTML slider to an exact cursor, including between animation frames. */
export async function seek(page, ms) {
  await page.locator('#time').evaluate((input, time) => {
    input.value = time
    input.dispatchEvent(new Event('input', { bubbles: true }))
  }, ms)
}

/** Advance only the browser clock. Run every pending animation callback once per frame. */
export async function manualFrames(page) {
  await page.evaluate(() => {
    const queue = new Map()
    let now = 0,
      next = 0
    performance.now = () => now
    window.requestAnimationFrame = (callback) => {
      queue.set(++next, callback)
      return next
    }
    window.cancelAnimationFrame = (id) => queue.delete(id)
    window.advance = (delta) => {
      if (delta === null) return queue.size
      now += delta
      for (const [id, callback] of [...queue]) {
        if (queue.delete(id)) callback(now)
      }
      return queue.size
    }
  })
  return (...deltas) => page.evaluate((steps) => steps.map((delta) => window.advance(delta)), deltas)
}

/** Hold exactly one submission while the author edits or renders another draft. */
export async function duringRender(page, edit) {
  const gate = Promise.withResolvers()
  await page.route(
    '**/render',
    async (route) => {
      await gate.promise
      await route.continue()
    },
    { times: 1 },
  )
  try {
    const [request] = await Promise.all([page.waitForRequest('**/render'), page.locator('#render').click()])
    await edit()
    const finished = page.waitForEvent('requestfinished', (r) => r === request)
    gate.resolve()
    await finished
    await page.evaluate(
      () => new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve))),
    )
  } finally {
    gate.resolve()
  }
}
