/** Exercise the packed editor against a loopback server speaking preview protocol v1. */
import { after, before, test } from 'node:test'
import assert from 'node:assert/strict'
import { createServer } from 'node:http'
import { once } from 'node:events'
import { readFileSync, readdirSync } from 'node:fs'
import { json } from 'node:stream/consumers'
import { chromium } from 'playwright-core'
import { examples } from '../scripts/demo/examples.mjs'
import { diskChange } from '../apps/web/preview/document.mjs'

const policy = "default-src 'none'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; font-src 'self'; worker-src 'self'; connect-src 'self'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'"
const assets = new Map(readdirSync('dist/preview').map((file) => [file, readFileSync('dist/preview/' + file)]))
const types = { js: 'text/javascript', css: 'text/css', html: 'text/html', woff2: 'font/woff2' }
const missing = { message: 'File is gone.', repair: 'Restore the file.' }
const first = { id: 'a', name: 'docs/refunds.md' }
const second = { id: 'b', name: 'empty.md' }

function serve(disk) {
  return createServer(async (req, res) => {
    res.setHeader('Content-Security-Policy', policy)
    if (!req.url.startsWith('/api/')) {
      const file = req.url.slice(1) || 'index.html'
      if (!assets.has(file)) return res.writeHead(404).end()
      return res.writeHead(200, { 'Content-Type': types[file.split('.').at(-1)] }).end(assets.get(file))
    }
    const send = (body, status = 200) => res.writeHead(status, { 'Content-Type': 'application/json' }).end(JSON.stringify(body))
    if (req.headers.authorization !== 'Bearer local' || disk.expired)
      return send({ error: { message: 'Expired.', repair: 'Restart.' } }, 401)
    if (req.url === '/api/files') return send({ files: [first, second] })
    if (req.url === '/api/changes') {
      disk.stream = res
      res.writeHead(200, { 'Content-Type': 'application/x-ndjson' })
      return res.write('{"alive":true}\n')
    }
    if (req.url === '/api/files/b' && !disk.gone) return send({ ...second, markdown: '', revision: 'empty' })
    if (req.url !== '/api/files/a') return send({ error: missing }, 404)
    if (req.method === 'GET') return send({ ...first, ...disk.file })
    const { markdown, base } = await json(req)
    if (disk.failure === 'bad') return res.end('<html>')
    if (disk.failure) return send({ error: missing }, 404)
    if (base !== disk.file.revision) return send(disk.file, 409)
    await disk.delay
    disk.file = { markdown: disk.normalize?.(markdown) ?? markdown, revision: 'saved' }
    send({ revision: 'saved' })
  })
}

let browser
before(async () => { browser = await chromium.launch() })
after(() => browser?.close())

async function preview(t, markdown = 'Original', hash = '#preview/local') {
  const disk = { file: { markdown, revision: 'original' } }
  const server = serve(disk)
  server.listen(0, '127.0.0.1')
  await once(server, 'listening')
  t.after(async () => {
    server.closeAllConnections()
    await new Promise((resolve) => server.close(resolve))
  })
  const context = await browser.newContext({ permissions: ['clipboard-read', 'clipboard-write'] })
  const page = await context.newPage()
  const errors = []
  page.on('pageerror', (error) => errors.push(error.message))
  t.after(async () => {
    await context.close()
    assert.deepEqual(errors, [])
  })
  page.setDefaultTimeout(8000)
  await page.goto('http://127.0.0.1:' + server.address().port + '/' + hash)
  const input = page.getByLabel('Diagram source')
  const button = (name) => page.getByRole('button', { name, exact: true })
  if (hash) await input.waitFor()
  function write(markdown) {
    disk.file = { markdown, revision: 'external' }
    disk.stream.write('{"id":"a",')
    disk.stream.write('"revision":"external"}\n')
  }
  return { page, disk, input, button, write }
}

test('disk edits replace only clean text and matching edits are already saved', () => {
  assert.equal(diskChange('old', 'old', 'new'), 'replace')
  assert.equal(diskChange('old', 'old', 'new', true), 'conflict')
  assert.equal(diskChange('old', 'mine', 'new'), 'conflict')
  assert.equal(diskChange('old', 'mine', 'mine'), 'saved')
  assert.equal(diskChange('old', 'mine', 'old'), 'unchanged')
})

test('following a disk edit keeps the view, step, scroll and cursor line', async (t) => {
  const { page, input, button, write } = await preview(t, examples.shop)
  for (const name of ['Explore Payments', 'Explore Retries', 'Attempt']) await button(name).first().click()
  await page.getByText(/shop.payments.retry · attempt ·/).waitFor()
  await input.evaluate((el) => {
    el.setSelectionRange(el.value.indexOf('%%@poster queued'), el.value.indexOf('%%@poster queued'))
    el.scrollTop = 480
  })
  const canvas = page.locator('.pg-canvas')
  const scroll = await canvas.evaluate((el) => { el.scrollTop = 100; return el.scrollTop })
  assert.ok(scroll > 0)
  write(examples.shop.replace('What happens', 'What now happens').replace('Retry worker', 'Retry service'))
  await page.getByRole('heading', { name: /What now happens/ }).waitFor()
  await page.getByText(/shop.payments.retry · attempt ·/).waitFor()
  assert.equal(await canvas.evaluate((el) => el.scrollTop), scroll)
  assert.deepEqual(await input.evaluate((el) => [el.scrollTop, el.value.slice(0, el.selectionStart).split('\n').length]), [480, 55])
})

test('Copy reference names the child fence on screen', async (t) => {
  const markdown = [
    '# Refunds', '', 'Choose an order.', '', '```mermaid', 'flowchart LR', 'cart --> orders[Orders]',
    '%%@relay 1', '%%@view shop "Shop"', '```', '', '', '',
    '```mermaid', 'flowchart LR', 'order --> refund', '%%@relay 1', '%%@view shop.orders', '```',
  ].join('\n')
  const { page, button } = await preview(t, markdown)
  await button('Explore Orders').click()
  await page.getByText(/shop.orders ·/).waitFor()
  await button('Copy reference').click()
  await page.getByText('Copied to clipboard').waitFor()
  assert.equal(await page.evaluate(() => navigator.clipboard.readText()), 'docs/refunds.md:14 shop.orders')
})

test('a disk change waits for Keep mine and the next save uses the new base', async (t) => {
  const { page, input, button, write, disk } = await preview(t)
  await input.fill('Mine')
  write('Theirs')
  await page.getByText('This file changed on disk.').waitFor()
  assert.equal(await input.inputValue(), 'Mine')
  assert.ok(await button('Save').isDisabled())
  await button('Keep mine').click()
  assert.equal(disk.file.markdown, 'Theirs')
  await input.press('Control+s')
  await page.locator('button:disabled', { hasText: /^Save$/ }).waitFor()
  assert.equal(disk.file.markdown, 'Mine')
})

test('a stale save offers Take the file’s without overwriting it', async (t) => {
  const { input, button, disk } = await preview(t)
  await input.fill('Mine')
  disk.file = { markdown: 'Theirs', revision: 'external' }
  await button('Save').click()
  await button("Take the file's").click()
  assert.equal(await input.inputValue(), 'Theirs')
  assert.ok(await button('Save').isDisabled())
  assert.equal(disk.file.markdown, 'Theirs')
})

for (const [failure, message] of [['missing', 'File is gone. Restore the file.'], ['bad', /unreadable reply/], ['expired', /expired.*relay preview/]]) {
  test('a failed save keeps edits and warns before closing: ' + failure, async (t) => {
    const { page, input, button, disk } = await preview(t)
    disk.expired = failure === 'expired'
    disk.failure = failure
    await input.fill('Unsaved')
    await input.press('Meta+s')
    await page.getByText(message).waitFor()
    assert.equal(await input.inputValue(), 'Unsaved')
    assert.ok(await button('Save').isEnabled())
    await button('Copy text').click()
    await page.getByText('Copied to clipboard').waitFor()
    assert.equal(await page.evaluate(() => navigator.clipboard.readText()), 'Unsaved')
    const warning = page.waitForEvent('dialog')
    await page.close({ runBeforeUnload: true })
    const dialog = await warning
    assert.equal(dialog.type(), 'beforeunload')
    await dialog.dismiss()
  })
}

test('the stream reconnects and reads changes missed while offline', async (t) => {
  const { page, disk, input } = await preview(t)
  disk.stream.end()
  await page.getByText(/Reconnecting/).waitFor()
  disk.file = { markdown: 'While offline', revision: 'offline' }
  await page.getByText('While offline', { exact: true }).last().waitFor()
  assert.equal(await input.inputValue(), 'While offline')
  assert.equal(await page.getByText(/Reconnecting/).count(), 0)
})

test('switching asks about edits before opening an empty file', async (t) => {
  const { page, input } = await preview(t)
  await input.fill('Unsaved')
  const files = page.getByLabel('File', { exact: true })
  for (const discard of [false, true]) {
    const warning = page.waitForEvent('dialog')
    await files.selectOption('b')
    const dialog = await warning
    if (discard) await dialog.accept()
    else await dialog.dismiss()
    await page.locator('#files:enabled').waitFor()
    assert.equal(await input.inputValue(), discard ? '' : 'Unsaved')
  }
})

test('line endings that a save restores are not a conflict', async (t) => {
  const { page, input, button, disk } = await preview(t, 'One\r\nTwo\r\n')
  disk.normalize = (text) => text.replace(/\r?\n/g, '\r\n')
  await input.fill('')
  await input.fill('New\nText\n')
  await button('Save').click()
  await page.locator('button:disabled', { hasText: /^Save$/ }).waitFor()
  assert.equal(disk.file.markdown, 'New\r\nText\r\n')
  await input.fill('New\nText\nMore\n')
  disk.stream.write(JSON.stringify({ id: 'a', unavailable: missing }) + '\n')
  await page.getByText('File is gone. Restore the file.').waitFor()
  disk.stream.write('{"id":"a","revision":"saved"}\n')
  await page.locator('#problem').waitFor({ state: 'hidden' })
  assert.equal(await page.locator('#conflict').isVisible(), false)
  assert.equal(await input.inputValue(), 'New\nText\nMore\n')
  assert.ok(await button('Save').isEnabled())
})

test('links in the document keep the address that a reload needs', async (t) => {
  const { page, input } = await preview(t, [
    '# Top', '', '[jump](#top)', '', '```mermaid', 'flowchart LR', 'a[Cart] --> b[Pay]',
    'click a "#two"', 'click b "refunds.md"', '```',
  ].join('\n'))
  const address = page.url()
  for (const name of ['jump', 'Cart']) await page.getByRole('link', { name }).first().click()
  assert.equal(page.url(), address)
  await page.getByRole('link', { name: 'Pay' }).first().click()
  await page.getByText(/does not follow links to other files/).waitFor()
  assert.equal(page.url(), address)
  await page.reload()
  await input.waitFor()
  assert.match(await input.inputValue(), /Cart/)
})

test('a failed switch names the other file, and a cancelled one keeps the failed save', async (t) => {
  const { page, input, button, disk } = await preview(t)
  const files = page.getByLabel('File', { exact: true })
  disk.failure = 'missing'
  await input.fill('Unsaved')
  await button('Save').click()
  await page.getByText('File is gone. Restore the file.').waitFor()
  page.once('dialog', (dialog) => dialog.dismiss())
  await files.selectOption('b')
  await page.locator('#files:enabled').waitFor()
  assert.equal(await page.locator('#problem span').textContent(), 'File is gone. Restore the file.')
  disk.gone = true
  await files.selectOption('b')
  await page.getByText('empty.md: File is gone.').waitFor()
  assert.equal(await files.inputValue(), 'a')
})

test('CR-only files keep their line endings and unnamed references omit the path', async (t) => {
  const { page, input, button, disk } = await preview(t, 'Title\r\r```mermaid\rflowchart LR\ra --> b\r```')
  await button('Copy reference').click()
  await page.getByText('Copied to clipboard').waitFor()
  assert.equal(await page.evaluate(() => navigator.clipboard.readText()), 'docs/refunds.md:3')
  await input.fill('New\nTitle\n')
  await button('Save').click()
  await page.locator('button:disabled', { hasText: /^Save$/ }).waitFor()
  assert.equal(disk.file.markdown, 'New\rTitle\r')
})

test('a missing token explains how to reopen preview', async (t) => {
  const { page } = await preview(t, '', '')
  await page.getByText(/Run relay preview again/).waitFor()
  assert.equal(await page.getByRole('textbox', { name: 'Diagram source' }).count(), 0)
})

test('typing during a save leaves the new edit unsaved', async (t) => {
  const { page, input, disk, button } = await preview(t)
  const delay = Promise.withResolvers()
  disk.delay = delay.promise
  await input.fill('First edit')
  await button('Save').click()
  await button('Saving…').waitFor()
  await input.fill('Second edit')
  delay.resolve()
  await button('Save').waitFor()
  assert.equal(disk.file.markdown, 'First edit')
  assert.equal(await input.inputValue(), 'Second edit')
  assert.ok(await button('Save').isEnabled())
  await button('Save').click()
  await page.locator('button:disabled', { hasText: /^Save$/ }).waitFor()
  assert.equal(disk.file.markdown, 'Second edit')
})

test('a missing file can return with the same edits without a conflict', async (t) => {
  const { page, input, disk, button, write } = await preview(t)
  await input.fill('Mine')
  disk.stream.write(JSON.stringify({ id: 'a', unavailable: missing }) + '\n')
  await page.getByText('File is gone. Restore the file.').waitFor()
  assert.equal(await input.inputValue(), 'Mine')
  write('Mine')
  await page.locator('button:disabled', { hasText: /^Save$/ }).waitFor()
  assert.equal(await button('Keep mine').count(), 0)
  assert.equal(await page.getByText('File is gone. Restore the file.').count(), 0)
})

test('the page draws in the theme the command wrote on it', async (t) => {
  const html = assets.get('index.html')
  t.after(() => assets.set('index.html', html))
  assets.set('index.html', html.toString().replace('<html', '<html data-theme="press"'))
  const { page } = await preview(t, examples.shop)
  await page.locator('figure[data-print="halftone"]').first().waitFor()
})

test('inspecting incoming edits keeps the draft and save lock until a choice', async (t) => {
  const { page, input, button, write, disk } = await preview(t)
  await input.fill('My draft')
  write('First edit')
  await button('View disk version').click()
  const dialog = page.getByRole('dialog')
  await dialog.getByText('First edit').waitFor()
  write('Latest <b>edit</b>')
  await dialog.getByText('Latest <b>edit</b>').waitFor()
  await dialog.getByRole('button', { name: 'Close' }).click()
  await dialog.waitFor({ state: 'hidden' })
  assert.equal(await input.inputValue(), 'My draft')
  assert.equal(disk.file.markdown, 'Latest <b>edit</b>')
  assert.ok(await button('Save').isDisabled())
  await button("Take the file's").click()
  assert.equal(await input.inputValue(), 'Latest <b>edit</b>')
})

test('the disk viewer closes when a file disappears or the versions agree', async (t) => {
  const { page, input, button, write, disk } = await preview(t)
  await input.fill('My draft')
  write('External edit')
  await button('View disk version').click()
  const dialog = page.getByRole('dialog')
  await dialog.getByText('External edit').waitFor()
  disk.stream.write(JSON.stringify({ id: 'a', unavailable: missing }) + '\n')
  await page.getByText('File is gone. Restore the file.').waitFor()
  await dialog.waitFor({ state: 'hidden' })
  assert.ok(!(await button('View disk version').isVisible()) || await button('View disk version').isDisabled())
  write('Back on disk')
  await button('View disk version').click()
  await dialog.getByText('Back on disk').waitFor()
  write('My draft')
  await dialog.waitFor({ state: 'hidden' })
  assert.equal(await input.inputValue(), 'My draft')
  assert.equal(await button('Keep mine').count(), 0)
  assert.ok(await button('Save').isDisabled())
})

test('a save conflict restores inspection before the change stream reports a recovered file', async (t) => {
  const { page, input, button, disk } = await preview(t)
  await input.fill('My draft')
  disk.stream.write(JSON.stringify({ id: 'a', unavailable: missing }) + '\n')
  await page.getByText('File is gone. Restore the file.').waitFor()
  disk.file = { markdown: 'Restored with edits', revision: 'restored' }
  await button('Save').click()
  await button('View disk version').click()
  await page.getByRole('dialog').getByText('Restored with edits').waitFor()
  assert.equal(await input.inputValue(), 'My draft')
  assert.equal(disk.file.markdown, 'Restored with edits')
})
