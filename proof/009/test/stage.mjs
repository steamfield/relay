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

/** Inspect a specific demo and await the matched rendering. */
export async function visit(env, t, name, width = 1120) {
  const page = await env.browser.newPage({ viewport: { width, height: width < 420 ? 640 : 860 } })
  page.setDefaultTimeout(10000)
  const errors = []
  page.on('pageerror', (error) => errors.push(error.message))
  t.after(async () => {
    await page.close()
    if (errors.length) throw new Error(errors.join('\n'))
  })
  await page.goto(env.url + '/#' + name)
  await page.locator('#drawing svg').first().waitFor()
  return page
}
