/** Capture an isolated run of the real demo, including rebuilding an edited document. */
import { chromium } from 'playwright-core'
import { server } from '../../scripts/demo/server.mjs'
import { once } from 'node:events'
import { writeFileSync } from 'node:fs'
import assert from 'node:assert/strict'

const http = server().listen(0, '127.0.0.1')
await once(http, 'listening')
const origin = 'http://127.0.0.1:' + http.address().port
const browser = await chromium.launch()
const records = []
try {
  for (const width of [1120, 360]) {
    const page = await browser.newPage({
      viewport: { width, height: width > 600 ? 860 : 640 },
      hasTouch: true,
    })
    page.setDefaultTimeout(5000)
    const failures = []
    page.on('pageerror', (e) => failures.push(e.message))
    const map = page.locator('figure:visible .relay-map')
    const camera = page.locator('.relay-camera')
    const root = page.locator('[data-relay-active]')
    const button = (name) => page.getByRole('button', { name, exact: true })
    async function capture(name, path) {
      await camera.waitFor({ state: 'detached' })
      assert.equal(await root.getAttribute('data-relay-path'), path)
      const result = await root.evaluate((el) => {
        const path = el.querySelector('.relay-path').getBoundingClientRect()
        const toggle = el.querySelector('.relay-views').getBoundingClientRect()
        const map = [...el.querySelectorAll('.relay-map')].find((el) => el.clientWidth)
        return {
          path: el.dataset.relayPath,
          title: el.querySelector('[role=heading]').textContent,
          focus: document.activeElement.ariaLabel ?? document.activeElement.tagName,
          time: el.querySelector('input[type=range]')?.value,
          transfer: el.querySelector('[data-packet]')?.getAttribute('data-packet'),
          scroll: [map.scrollLeft, map.scrollTop],
          width: map.clientWidth,
          height: map.clientHeight,
          viewsInset: Math.round(path.right - toggle.right),
        }
      })
      assert.equal(result.viewsInset, 0)
      records.push({ name, width, ...result })
      await page.screenshot({ path: new URL(name + '-' + width + '.png', import.meta.url).pathname })
    }
    await page.goto(origin + '/#platform')
    await root.waitFor()
    await capture('platform', 'shop')
    await map.getByRole('button', { name: 'Explore Orders' }).tap()
    await capture('orders', 'shop.orders')
    await map.getByRole('button', { name: 'Explore Payment client' }).press('Enter')
    await capture('payment-client', 'shop.orders.payclient')
    await page.locator('#edit').click()
    const source = page.locator('#source')
    await source.fill((await source.inputValue()).replace('Circuit breaker', 'Open gate'))
    await source.press('Control+Enter')
    await page.locator('figure:visible svg:visible').getByText('Open gate', { exact: true }).waitFor()
    await capture('edited', 'shop.orders.payclient')
    await button('Back to Orders').click()
    await button('Back to Shop platform').click()
    await page.locator('[data-example=shop]').click()
    await page.locator('.relay-controls input').evaluate((el) => {
      el.value = '350'
      el.dispatchEvent(new Event('input', { bubbles: true }))
    })
    await capture('shop', 'shop')
    await map.getByRole('button', { name: 'Explore Payments' }).tap()
    await capture('payments', 'shop.payments')
    await map.getByRole('button', { name: 'Explore Retries' }).tap()
    await capture('retries', 'shop.payments.retry')
    await button('Play from start').click()
    await button('Replay').waitFor({ timeout: 15000 })
    await button('Back to Payments').click()
    await button('Back to Shop').click()
    await capture('returned', 'shop')
    assert.equal(records.at(-1).time, '350')
    assert.equal(records.at(-1).transfer, 'orders>payments')
    assert.deepEqual(failures, [])
    await page.close()
  }
  writeFileSync(
    new URL('trace.json', import.meta.url),
    JSON.stringify({ browser: browser.version(), records }, null, 2) + '\n',
  )
} finally {
  await browser.close()
  http.close()
}
