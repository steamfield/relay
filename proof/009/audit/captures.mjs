/** Inspect actual SVG ink at the author and reader widths, including the live narrow rail. */
import { mkdirSync, writeFileSync } from 'node:fs'
import { stage } from '../test/stage.mjs'
import { fileURLToPath } from 'node:url'
import assert from 'node:assert/strict'

const folder = fileURLToPath(new URL('../../../evidence/009/screens/', import.meta.url))
mkdirSync(folder, { recursive: true })
const browserErrors = [],
  results = []
const env = await stage()
try {
  for (const width of [1120, 720, 360, 320]) {
    const page = await env.browser.newPage({
      viewport: { width, height: width < 400 ? 640 : 840 },
      reducedMotion: 'no-preference',
    })
    page.setDefaultTimeout(8500)
    page.on('pageerror', (e) => browserErrors.push(String(e)))
    async function record(name, appearance = 'light') {
      const drawing = page.locator('#drawing')
      await drawing.locator('svg').waitFor()
      const observation = await drawing.evaluate((container) => {
        const svg = container.querySelector('svg')
        const labels = [...svg.querySelectorAll('text')].filter((n) => n.getBoundingClientRect().width > 0)
        const bounds = svg.getBoundingClientRect()
        const scale = svg.getScreenCTM().a
        const failures = []
        for (const text of labels) {
          const b = text.getBoundingClientRect()
          const plate = text.closest('[data-node]')?.querySelector('.face')?.getBoundingClientRect() ?? bounds
          if (
            b.left < plate.left - 0.5 ||
            b.right > plate.right + 0.5 ||
            b.top < plate.top - 0.5 ||
            b.bottom > plate.bottom + 0.5
          )
            failures.push(text.textContent)
        }
        return {
          slot: container.getRootNode().host.clientWidth,
          svg: [bounds.width, bounds.height],
          scale,
          minPx: Math.min(...labels.map((n) => parseFloat(getComputedStyle(n).fontSize) * scale)),
          clipped: failures,
          overflow: document.documentElement.scrollWidth > innerWidth,
          scroll: container.scrollWidth > container.clientWidth + 1,
          firstScreen: labels
            .filter((n) => {
              const b = n.getBoundingClientRect()
              return b.top >= 0 && b.bottom <= innerHeight && b.left >= 0 && b.right <= innerWidth
            })
            .map((n) => n.textContent),
        }
      })
      results.push({ width, name, appearance, ...observation })
      const file = folder + name + '-' + appearance + '-' + width
      if (width === 1120 || width === 360) {
        await page.screenshot({ path: file + '.png' })
        if (appearance === 'light') {
          await page.locator('relay-figure').screenshot({ path: file + '-figure.png', animations: 'disabled' })
        }
      }
      if (observation.clipped.length || observation.minPx < 12 || observation.overflow || observation.scroll)
        console.log(name, width, appearance, JSON.stringify(observation).slice(0, 124))
    }
    for (const name of [
      'platform',
      'shop',
      'rr',
      'billing',
      'foreman',
      'checkout',
      'plain-billing',
      'plain-checkout',
      'plain-rr',
      'plain-platform',
      'plain-foreman',
      'transfer',
    ]) {
      await page.goto('about:blank')
      await page.goto(env.url + '/#' + name)
      await record(name)
      if (
        (width === 1120 || width === 360) &&
        ['rr', 'billing', 'foreman', 'platform', 'transfer'].includes(name)
      ) {
        await page.emulateMedia({ colorScheme: 'dark' })
        await record(name, 'dark')
        await page.emulateMedia({ colorScheme: 'light' })
        await page.locator('relay-figure').evaluate((el) => (el.style.filter = 'grayscale(1)'))
        await record(name, 'gray')
        await page.locator('relay-figure').evaluate((el) => (el.style.filter = ''))
      }
      if (['platform', 'shop'].includes(name)) {
        await page.emulateMedia({ reducedMotion: 'reduce' })
        const views =
          name === 'platform' ? ['orders', 'orders.payclient'] : ['payments', 'payments.retry', 'orders']
        for (const path of views) {
          await page.locator('#explore').click()
          await page.locator('[data-go="shop.' + path + '"]').click()
          await page.locator('relay-figure[data-path="shop.' + path + '"]').waitFor()
          await record(name + '-' + path)
        }
        await page.emulateMedia({ reducedMotion: 'no-preference' })
      }
    }
    await page.close()
  }
  writeFileSync(folder + '../bounds.json', JSON.stringify(results, null, 2) + '\n')
  assert.deepEqual(browserErrors, [])
  assert.deepEqual(
    results
      .filter(
        (o) =>
          o.overflow ||
          o.minPx < 12 ||
          o.clipped.length ||
          o.scale !== 1 ||
          (o.scroll && !['platform', 'plain-platform'].includes(o.name)),
      )
      .map((r) => [r.name, r.width, r.clipped]),
    [],
  )
  console.log('Verified', results.length, 'rendered cases.')
} finally {
  await env.close()
}
