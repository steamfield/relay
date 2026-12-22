import { chromium } from 'playwright-core'
import { webServer } from '../../scripts/web/server.mjs'
import assert from 'node:assert/strict'

const server = webServer()
await new Promise((r) => server.listen(0, '127.0.0.1', r))
const browser = await chromium.launch()
try {
  for (const width of [1120, 360]) {
    const page = await browser.newPage({ viewport: { width, height: 800 } })
    const errors = []
    page.on('pageerror', (e) => errors.push(e.message))
    await page.goto('http://127.0.0.1:' + server.address().port + '/relay/#read')
    await page.locator('#article .read-source').first().waitFor()
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth), width)
    await page.screenshot({ path: 'evidence/021/article-' + width + '.png' })
    await page.locator('#jump').selectOption({ label: 'When delivery is delayed' })
    assert.equal(await page.evaluate(() => document.activeElement.textContent), 'When delivery is delayed')
    await page.screenshot({ path: 'evidence/021/delivery-' + width + '.png' })
    await page.emulateMedia({ media: 'print' })
    assert.deepEqual(await page.locator('#article :is(h1,h2)').allTextContents(), [
      'How a receipt reaches the customer',
      'When delivery is delayed',
      'The mailer picks up the receipt',
      'The provider is busy and the mailer waits',
      'The provider accepts the retry and confirms delivery',
      'Check the result',
      'Order history records the delivery',
      'Related sequence',
    ])
    assert.equal(await page.locator('#article p').last().innerText(), 'The article ends here.')
    assert.equal(await page.locator('.shell').isVisible(), false)
    assert.deepEqual(errors, [])
    console.log('Read passed at', width, 'px in Chromium', browser.version())
    await page.close()
  }
} finally {
  await browser.close()
  server.close()
}
