/** Capture the deployed subpath with real compiler and browser workers. Run after npm run build:web. */
import { chromium } from 'playwright-core'
import { writeFile } from 'node:fs/promises'
import { webServer } from '../../scripts/web/server.mjs'
import assert from 'node:assert/strict'
const server = webServer()
await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve))
const origin = 'http://127.0.0.1:' + server.address().port
const path = (name) => new URL(name, import.meta.url)
const browser = await chromium.launch()
const page = await browser.newPage({ viewport: { width: 1360, height: 860 } })
const errors = []
const requests = []
page.on('pageerror', (e) => errors.push(e.message))
page.on('request', (r) => requests.push(r.url().replace(origin, '')))
const get = (name) => page.locator('[data-pg=' + name + ']')
const ready = () => page.locator('.pg-foot [data-state=ready]').waitFor()
const shot = async (name) => page.screenshot({ path: path(name + '.png').pathname })
try {
  await page.goto(origin + '/relay/')
  await ready()
  const cold = await page.evaluate(() => performance.now())
  await shot('shop')
  await page.selectOption('#examples', 'foreman')
  await ready()
  await page.getByRole('button', { name: 'Resume', exact: true }).click()
  const source = await get('input').inputValue()
  const warm = performance.now()
  await get('input').fill(source.replace('site-commands', 'site-inbox'))
  await ready()
  const warmEdit = performance.now() - warm
  await shot('resume')
  const [download] = await Promise.all([page.waitForEvent('download'), get('svg').click()])
  await download.saveAs(path('resume.svg').pathname)
  await get('input').fill(source.replace('%%@state commands', '%%@state unknown'))
  await page.locator('.pg-foot [data-state=error]').waitFor()
  await get('issues')
    .getByRole('button', { name: /^Line / })
    .first()
    .click()
  await shot('repair')
  await page.setViewportSize({ width: 360, height: 760 })
  await get('input').fill(source)
  await ready()
  await shot('mobile-source')
  await get('previewTab').click()
  await shot('mobile-preview')
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth), 360)
  assert.deepEqual(errors, [])
  assert.ok(requests.every((r) => r.startsWith('/relay/') || r === '/favicon.ico' || r.startsWith('blob:')))
  await writeFile(
    path('measurements.json'),
    JSON.stringify(
      {
        chromium: browser.version(),
        startToFirstShopMs: Math.round(cold),
        editToRenamedForemanMs: Math.round(warmEdit),
        file: download.suggestedFilename(),
        errors,
        requests,
      },
      null,
      2,
    ) + '\n',
  )
} finally {
  await browser.close()
  server.close()
}
