/** Playground's "Edit parts": small changes to a drawing without its syntax, each one step to undo. */
import { after, before, test } from 'node:test'
import assert from 'node:assert/strict'
import { chromium } from 'playwright-core'
import { webServer } from '../scripts/web/server.mjs'

const server = webServer()
let browser, url
before(async () => {
  await new Promise((done) => server.listen(0, '127.0.0.1', done))
  url = 'http://127.0.0.1:' + server.address().port + '/relay/'
  browser = await chromium.launch()
})
after(async () => {
  server.close()
  await browser?.close()
})

const fence = (...lines) => ['```mermaid', ...lines, '```', ''].join('\n')
const shop = fence('flowchart LR', 'web[Website] --> api[Orders API]', 'api -->|Save| db[(Orders)]', 'api --> mail[Mailer]',
  '%%@relay 1', '%%@view shop "Shop"')

async function playground(t, source, { width = 1280 } = {}) {
  const page = await browser.newPage({ viewport: { width, height: 820 } })
  const errors = []
  page.on('pageerror', (error) => errors.push(error.message))
  t.after(async () => {
    await page.close()
    assert.deepEqual(errors, [])
  })
  page.setDefaultTimeout(7500)
  await page.goto(url)
  const settled = () => page.locator('.pg-foot [data-state=ready]').waitFor({ state: 'attached' })
  await settled()
  const input = page.locator('[data-pg=input]')
  if (await input.isVisible()) await input.fill(source)
  else {
    await page.getByRole('button', { name: 'Source', exact: true }).click()
    await input.fill(source)
    await page.getByRole('button', { name: 'Preview', exact: true }).click()
  }
  const drawn = (name) => page.locator('.pg-article [data-layout]:visible').getByText(name, { exact: true }).first().waitFor()
  const panel = page.getByRole('region', { name: 'Edit parts' })
  const open = async () => {
    await page.getByRole('button', { name: 'Edit parts' }).click()
    await panel.waitFor()
  }
  return { page, input, drawn, panel, open }
}
const undo = process.platform === 'darwin' ? 'Meta+z' : 'Control+z'

test('a new name changes the source and the drawing, and one Undo takes it back', async (t) => {
  const { page, input, drawn, panel, open } = await playground(t, shop)
  await drawn('Website')
  await open()
  await panel.getByRole('combobox', { name: 'Part' }).selectOption({ label: 'Website' })
  await panel.getByRole('textbox', { name: 'Name', exact: true }).fill('Storefront')
  await panel.getByRole('button', { name: 'Rename' }).click()
  await drawn('Storefront')
  assert.equal(await input.inputValue(), shop.replace('Website', 'Storefront'))
  await input.press(undo)
  assert.equal(await input.inputValue(), shop)
})

test('a click on a part chooses it', async (t) => {
  const { page, drawn, panel, open } = await playground(t, shop)
  await drawn('Mailer')
  await open()
  await page.locator('.pg-article [data-layout]:visible [data-node=mail]').click()
  assert.equal(await panel.getByRole('textbox', { name: 'Name', exact: true }).inputValue(), 'Mailer')
})

test('a diagram added inside a part opens, with its words selected in the source', async (t) => {
  const { input, drawn, panel, open } = await playground(t, shop)
  await drawn('Orders API')
  await open()
  await panel.getByRole('combobox', { name: 'Part' }).selectOption({ label: 'Orders API' })
  await panel.getByRole('combobox', { name: 'Add a diagram inside' }).selectOption({ label: 'Flowchart' })
  await panel.getByRole('button', { name: 'Add', exact: true }).click()
  await drawn('New part')
  assert.match(await input.inputValue(), /%%@view shop\.api/)
  assert.equal(await input.evaluate((area) => area.value.slice(area.selectionStart, area.selectionEnd)), 'New part')
  await input.press(undo)
  assert.equal(await input.inputValue(), shop)
})

test('ticked parts move into a part of their own by keyboard', async (t) => {
  const { page, input, drawn, panel, open } = await playground(t, shop)
  await drawn('Mailer')
  await open()
  await panel.getByRole('combobox', { name: 'Part' }).selectOption({ label: 'Mailer' })
  await panel.getByText('Move into its own diagram').press('Enter')
  assert.ok(await panel.getByRole('checkbox', { name: 'Mailer' }).isChecked())
  await panel.getByRole('checkbox', { name: 'Orders', exact: true }).press('Space')
  await panel.getByRole('textbox', { name: 'Name of the new part' }).fill('Order data')
  await page.keyboard.press('Tab')
  await page.keyboard.press('Enter')
  await drawn('Order data')
  assert.match(await input.inputValue(), /%%@view shop\.order-data/)
  await input.press(undo)
  assert.equal(await input.inputValue(), shop)
})

test('a refusal is said in the panel and leaves the source', async (t) => {
  const source = shop.replace('%%@relay 1', 'style db fill:#eee\n%%@relay 1')
  const { input, drawn, panel, open } = await playground(t, source)
  await drawn('Orders')
  await open()
  await panel.getByRole('combobox', { name: 'Part' }).selectOption({ label: 'Orders' })
  await panel.getByText('Move into its own diagram').click()
  await panel.getByRole('textbox', { name: 'Name of the new part' }).fill('Data')
  await panel.getByRole('button', { name: 'Move', exact: true }).click()
  await panel.getByText('This style names a part that would move.').waitFor()
  assert.equal(await input.inputValue(), source)
})

test('the panel is off while the source has an error', async (t) => {
  const { page, input, drawn } = await playground(t, shop)
  await drawn('Website')
  await input.fill(shop.replace('[Website]', '[Website'))
  await page.locator('.pg-article .relay-stale').waitFor()
  assert.ok(await page.getByRole('button', { name: 'Edit parts' }).isDisabled())
})

test('a diagram pasted alone stays alone after a new name, and becomes Markdown when it gets a second one', async (t) => {
  const bare = 'flowchart LR\nweb[Website] --> api[Orders API]\n'
  const { input, drawn, panel, open } = await playground(t, bare)
  await drawn('Website')
  await open()
  await panel.getByRole('combobox', { name: 'Part' }).selectOption({ label: 'Website' })
  await panel.getByRole('textbox', { name: 'Name', exact: true }).fill('Shop')
  await panel.getByRole('button', { name: 'Rename' }).click()
  await drawn('Shop')
  assert.equal(await input.inputValue(), bare.replace('Website', 'Shop'))
  await panel.getByRole('combobox', { name: 'Add a diagram inside' }).selectOption({ label: 'State diagram' })
  await panel.getByRole('button', { name: 'Add', exact: true }).click()
  await drawn('New state')
  assert.match(await input.inputValue(), /^```mermaid\n/)
})

test('on a phone the panel works with the source out of sight', async (t) => {
  const { page, input, drawn, panel, open } = await playground(t, shop, { width: 375 })
  await drawn('Website')
  await open()
  await panel.getByRole('combobox', { name: 'Part' }).selectOption({ label: 'Website' })
  await panel.getByRole('textbox', { name: 'Name', exact: true }).fill('Storefront')
  await panel.getByRole('button', { name: 'Rename' }).click()
  await drawn('Storefront')
  assert.equal(await input.isVisible(), false)
  assert.equal(await input.inputValue(), shop.replace('Website', 'Storefront'))
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true)
})
