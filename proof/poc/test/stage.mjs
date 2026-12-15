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
