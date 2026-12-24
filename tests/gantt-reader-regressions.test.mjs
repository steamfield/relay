/** Keyboard focus and the copies a reader discards when a plan changes. */
import test, { after, before } from 'node:test'
import assert from 'node:assert/strict'
import { build } from 'esbuild'
import { chromium } from 'playwright-core'
import { document as read } from './fixtures.mjs'

const plan = read('Examples/plan-long')
let browser, script
before(async () => {
  const bundle = await build({
    stdin: { contents: "export { mountReader } from '@steamfield/relay/reader'", resolveDir: process.cwd() },
    bundle: true, format: 'iife', globalName: 'Relay', write: false,
  })
  script = bundle.outputFiles[0].text
  browser = await chromium.launch()
})
after(() => browser?.close())

async function phone(t) {
  const page = await browser.newPage({ viewport: { width: 360, height: 800 }, reducedMotion: 'reduce' })
  const errors = []
  page.on('pageerror', (error) => errors.push(error.message))
  t.after(async () => {
    await page.close()
    assert.deepEqual(errors, [])
  })
  page.setDefaultTimeout(5000)
  await page.setContent('<main></main>')
  await page.addStyleTag({ path: '.qa/web/reader.css' })
  await page.addScriptTag({ content: script })
  await page.evaluate(() => {
    window.reader = Relay.mountReader(document.querySelector('main')).value
    window.show = async (markdown, options) => {
      const article = await reader.update(markdown, options)
      return article.ok ? article.value.report.status : article.diagnostics[0].code
    }
  })
  return page
}

test('a phone keeps keyboard focus on the same row when the shop renames its part', async (t) => {
  const page = await phone(t)
  assert.equal(await page.evaluate((text) => show(text, { path: 'plan' }), plan), 'valid')
  const row = page.locator('.relay-row[data-task="carts"]')
  await row.waitFor()
  await row.focus()
  const renamed = plan.replace('carts[(Carts)]', 'carts[(Baskets)]')
  assert.equal(await page.evaluate((text) => show(text), renamed), 'valid')
  assert.equal(await page.evaluate(() => document.activeElement.dataset.task), 'carts')
  assert.equal(await row.getAttribute('aria-label'), 'Save carts for later, changes Baskets')
})

test('a broken plan leaves no destination on the drawing in its previous version', async (t) => {
  const page = await phone(t)
  assert.equal(await page.evaluate((text) => show(text, { path: 'plan' }), plan), 'valid')
  assert.equal(await page.locator('svg a[data-task="provider"][href]').count(), 2)
  assert.equal(await page.evaluate((text) => show(text), plan.replace('2027-08-02', '2027-99-02')), 'invalid')
  assert.equal(await page.locator('.relay-stale [data-node="provider"]').count(), 2)
  assert.equal(await page.locator('.relay-stale a[href]').count(), 0)
})

test('the early plan releases its explorer once the linked copy takes its place', async (t) => {
  const page = await phone(t)
  const mounted = await page.evaluate(async (text) => {
    const main = document.querySelector('main')
    let early
    main.addEventListener('relay-progress', () => {
      early ??= main.querySelector('[data-relay-path="plan"]')
    })
    await show(text)
    return [early.isConnected, early.hasAttribute('data-relay-active')]
  }, plan)
  assert.deepEqual(mounted, [false, false])
})
