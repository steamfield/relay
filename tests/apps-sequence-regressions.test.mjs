/** Edits that cross the boundary between an embedded diagram and its document or theme. */
import test from 'node:test'
import assert from 'node:assert/strict'
import { chromium } from 'playwright-core'
import { compileDocument } from '@steamfield/relay/markdown'
import { matchesEdit, openDocument } from '../apps/web/read/files.mjs'
import { webServer } from '../scripts/web/server.mjs'
import { document as read, value } from './fixtures.mjs'

test('Read rejects a change to the outer graph alongside an embedded message edit', async () => {
  const source = read('Examples/inside').replaceAll('\n', '\r\n')
  const document = value(compileDocument(source))
  const session = { documentId: 'shop', document, ...(await openDocument({ markdown: source })) }
  const target = { documentId: 'shop', revision: document.revision, blockIndex: 0 }
  const request = { ...target, source, range: document.blocks[0].range, path: 'shop.orders' }
  const revised = source.replace('Charge card', 'Take payment')
  assert.equal(matchesEdit(session, request, { ...target, markdown: revised }), true)
  const markdown = revised.replace('Website', 'Wrong')
  assert.equal(matchesEdit(session, request, { ...target, markdown }), false)
})

test('resetting one shade of green keeps the other after reload and undo', async (t) => {
  const server = webServer()
  t.after(() => server.close())
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve))
  const browser = await chromium.launch()
  t.after(() => browser.close())
  const page = await browser.newPage({ permissions: ['clipboard-write', 'clipboard-read'] })
  page.setDefaultTimeout(7500)
  await page.goto('http://127.0.0.1:' + server.address().port + '/relay/')
  const click = (name) => page.getByRole('button', { name, exact: true }).click()
  const green = page.getByRole('textbox', { name: 'Green', exact: true })
  const ready = () => page.locator('.pg-foot [data-state=ready]').waitFor({ state: 'attached' })
  await ready()
  await click('Colors')
  await green.fill('#121816')
  await ready()
  const hint = await green.getAttribute('aria-describedby')
  assert.match(await page.locator('#' + hint).innerText(), /contrast/)
  await page.reload()
  await ready()
  await click('Colors')
  assert.equal(await green.inputValue(), '#121816')
  await click('Dark')
  await ready()
  assert.equal(await green.inputValue(), '#c9e08f')
  await green.fill('#007700')
  await ready()
  await click('Relay’s colors')
  assert.equal(await green.inputValue(), '#c9e08f')
  await click('Undo')
  assert.equal(await green.inputValue(), '#007700')
  await click('Reset Green')
  await click('Copy as options')
  await page.getByText('Copied to clipboard', { exact: true }).waitFor()
  const copied = await page.evaluate(() => navigator.clipboard.readText())
  assert.deepEqual(JSON.parse(copied.slice('colors: '.length)), {
    swatches: { green: { light: '#121816', dark: '#c9e08f' } },
  })
})
