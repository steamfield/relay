/** Cases of a task that leads somewhere which the approved plan doesn't have. */
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { after, test } from 'node:test'
import { chromium } from 'playwright-core'
import { layout } from 'relay-diagrams/layout'
import { figure } from '../dist/render/figure.js'
import { value } from './fixtures.mjs'
import { linkedPlan, longPlan } from './gantt-fixtures.mjs'

const css = readFileSync(new URL(import.meta.resolve('relay-diagrams/figure.css')), 'utf8')

let browser
after(() => browser?.close())
async function show(t, view, links, { width = 1088, theme = 'light' } = {}) {
  const layouts = { wide: value(await layout(view, 1088)), compact: value(await layout(view, 328)) }
  const html = value(figure({ ...linkedPlan.scene, ...view, layouts }, 'plan', theme, undefined, false, { links }))
  browser ??= await chromium.launch()
  const page = await browser.newPage({ viewport: { width, height: 900 }, javaScriptEnabled: false })
  t.after(() => page.close())
  page.setDefaultTimeout(5000)
  await page.setContent('<!doctype html><style>body{margin:0}' + css + '</style>' + html)
  return page
}
const toShop = (task) => [{ task, to: 'shop', figureId: 'shop-v0' }]

const names = {
  payments: 'Payments', orders: 'Orders', carts: 'Carts',
  'payments.retries': 'Retries', 'payments.refunds': 'Refunds', 'api%2Ev2': 'API', 'api%2Ev2.login': 'Login',
}
for (const [paths, parts, words] of [
  [['orders', 'payments.retries'], ['orders', 'payments'], 'Changes Orders, and Retries, inside Payments'],
  [['payments.retries', 'payments.refunds', 'orders'], ['payments', 'orders'],
    'Changes Retries and Refunds, inside Payments, and Orders'],
  [['payments', 'payments.retries'], ['payments'], 'Changes Payments, and Retries, inside Payments'],
  [['api%2Ev2.login', 'carts'], ['api%2Ev2', 'carts'], 'Changes Login, inside API, and Carts'],
]) {
  test('the text says where ' + paths.join(' and ') + ' are', async (t) => {
    const view = structuredClone(linkedPlan.view)
    view.plan.tasks[1].changes = {
      view: 'shop',
      parts: parts.map((id) => ({ id: decodeURIComponent(id), name: names[id] })),
      paths: paths.map((path) => ({ path: 'shop.' + path, name: names[path] })),
    }
    const page = await show(t, view, toShop('provider'))
    assert.deepEqual(await page.locator('figcaption a').allTextContents(), [words])
  })
}

test('an address for a task that changes nothing draws no link', async (t) => {
  const page = await show(t, linkedPlan.view, toShop('old'))
  assert.equal(await page.locator('[data-node=old]').count(), 2)
  assert.equal(await page.locator('a, [data-node=old] [data-task]').count(), 0)
})

test('the top of the focus ring shows on the first task of a section that opens', async (t) => {
  const view = structuredClone(longPlan.view)
  view.plan.tasks[0].changes = linkedPlan.view.plan.tasks[0].changes
  const page = await show(t, view, toShop('interviews'), { width: 328 })
  await page.locator('summary').first().press('Enter')
  const link = page.locator('details a[data-task=interviews]')
  const row = await link.locator('.face').boundingBox()
  const above = () => page.screenshot({ clip: { x: row.x + 40, y: row.y - 6, width: 40, height: 4 } })
  const before = await above()
  await link.focus()
  assert.notDeepEqual(await above(), before)
})

test('the link in the text can be read on dark paper', async (t) => {
  const page = await show(t, linkedPlan.view, toShop('provider'), { theme: 'dark' })
  const color = await page.locator('figcaption a').evaluate((a) => getComputedStyle(a).color)
  assert.equal(color, 'rgb(149, 186, 255)')
})
