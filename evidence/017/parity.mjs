/** Exercise the distributed demo entries in real browser engines, without a simulated clock. */
import { chromium, firefox, webkit } from 'playwright-core'
import assert from 'node:assert/strict'
import { writeFileSync } from 'node:fs'
import { server } from '../../scripts/demo/server.mjs'

const web = server()
await new Promise((resolve) => web.listen(0, '127.0.0.1', resolve))
const url = 'http://127.0.0.1:' + web.address().port + '/'
const results = []
try {
  for (const engine of process.argv.includes('--firefox') ? [chromium, webkit, firefox] : [chromium, webkit]) {
    const browser = await engine.launch()
    try {
      const page = await browser.newPage({ viewport: { width: 1120, height: 840 } })
      const errors = []
      page.on('pageerror', (e) => errors.push(e.message))
      page.on('console', (m) => {
        if (m.type() === 'error') console.error(engine.name(), m.text().slice(0, 160))
      })
      page.setDefaultTimeout(8000)
      await page.goto(url + '#shop')
      await page.locator('.relay-play').waitFor()
      await page.getByRole('button', { name: 'Paid', exact: true }).click()
      await page.locator('[data-packet="bank>payments"],[data-packet="payments>bank"]').first().waitFor()
      await page.waitForFunction(() => document.querySelector('.relay-scrub input').value === '8500')
      assert.equal(await page.locator('.relay-play').innerText(), 'Continue')
      assert.equal(await page.locator('.relay-stage [data-node=orders]').getAttribute('data-state'), 'done')
      await page.locator('[data-example=platform]').click()
      await page.locator('.relay-enter[aria-label="Explore Orders"]').click()
      await page.locator('.relay-camera').waitFor({ state: 'detached' })
      await page.locator('.relay-enter[aria-label="Explore Payment client"]').click()
      await page.locator('.relay-camera').waitFor({ state: 'detached' })
      assert.equal(
        await page.locator('[data-relay-active]').getAttribute('data-relay-path'),
        'shop.orders.payclient',
      )
      await page.getByRole('button', { name: 'Back to Orders' }).click()
      await page.locator('.relay-camera').waitFor({ state: 'detached' })
      assert.equal(await page.locator('[data-relay-active]').getAttribute('data-relay-path'), 'shop.orders')
      const sizes = []
      for (const width of [1120, 720, 360, 320]) {
        await page.setViewportSize({ width, height: 720 })
        for (const dark of [false, true]) {
          if ((await page.locator('#theme').getAttribute('aria-pressed')) !== String(dark))
            await page.locator('#theme').click()
          const result = await page.evaluate(() => {
            const svg = [...document.querySelectorAll('figure:not([data-relay-away]) .relay-map svg')].find(
              (el) => el.getBoundingClientRect().width,
            )
            const map = svg.parentElement
            return [
              document.documentElement.scrollWidth,
              svg.dataset.layout,
              map.scrollWidth - map.clientWidth,
              getComputedStyle(svg.querySelector('rect')).fill,
            ]
          })
          assert.deepEqual(result, [
            width,
            width >= 720 ? 'wide' : 'compact',
            0,
            dark ? 'rgb(20, 27, 25)' : 'rgb(255, 255, 255)',
          ])
          sizes.push(result)
        }
      }
      await page.emulateMedia({ reducedMotion: 'reduce' })
      await page.locator('[data-example=foreman]').click()
      await page.getByRole('button', { name: 'Resume', exact: true }).click()
      assert.deepEqual(
        await page
          .locator('.relay-stage')
          .evaluate((stage) => [
            stage.querySelector('input').value,
            stage.querySelector('[data-node=commands]').dataset.state,
            !!stage.querySelector('[data-packet]'),
            stage.nextElementSibling.open,
          ]),
        ['12300', 'running', false, true],
      )
      assert.deepEqual(errors, [])
      results.push({
        engine: engine.name(),
        version: browser.version(),
        paid: 8500,
        path: 'shop.orders',
        sizes,
        errors,
      })
      console.log(engine.name(), browser.version(), 'passed')
    } finally {
      await browser.close()
    }
  }
} finally {
  web.close()
  writeFileSync(new URL('parity.json', import.meta.url), JSON.stringify(results, null, 2) + '\n')
}
