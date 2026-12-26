import assert from 'node:assert/strict'
import { existsSync } from 'node:fs'
import { mkdir, mkdtemp, readFile, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { after, before, test } from 'node:test'
import { firefox, webkit } from 'playwright-core'
import { webServer } from '../scripts/web/server.mjs'

const server = webServer()
before(async () => {
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve))
})
after(() => new Promise((resolve) => server.close(resolve)))

async function launch(t, engine) {
  let browser, home
  t.after(async () => {
    await browser?.close()
    if (home) await rm(home, { recursive: true, force: true })
  })
  if (engine !== firefox || process.platform !== 'darwin') {
    browser = await engine.launch()
    return browser
  }
  // Firefox on macOS needs writable folders outside its temporary profile.
  home = await mkdtemp(join(tmpdir(), 'relay-firefox-'))
  for (const folder of ['Library/Application Support', 'Downloads', 'Documents', 'Desktop'])
    await mkdir(join(home, folder), { recursive: true })
  browser = await engine.launch({ env: { ...process.env, CFFIXED_USER_HOME: home } })
  return browser
}

const markdown = [
  '```mermaid', 'flowchart LR', 'Parcel --> Door', '%%@relay 1',
  '%%@step dispatch "Dispatch parcel"', '%%@send Parcel -> Door',
  '%%@step received "Confirm receipt"', '%%@send Door -> Parcel', '```',
].join('\n')

async function drawn(page) {
  const drawing = page.getByLabel('Diagram preview').locator('svg:visible')
  for (const label of ['Parcel', 'Door']) await drawing.getByText(label, { exact: true }).first().waitFor()
}

async function paste(page) {
  await page.evaluate(() => document.body.append(document.createElement('textarea')))
  const field = page.locator('body > textarea')
  await field.press('ControlOrMeta+v')
  const text = await field.inputValue()
  await field.evaluate((el) => el.remove())
  return text
}

for (const engine of [firefox, webkit]) {
  const skip = !process.env.CI && !existsSync(engine.executablePath()) && engine.name() + ' not installed'
  test(engine.name() + ' draws, plays and exports a Playground draft', { skip }, async (t) => {
    const browser = await launch(t, engine)
    const errors = []
    async function open() {
      const page = await browser.newPage()
      page.setDefaultTimeout(7500)
      page.on('pageerror', ({ message }) => {
        // WebKit reports this when a resize takes a second frame. Nothing failed.
        if (!message.startsWith('ResizeObserver loop completed')) errors.push(message)
      })
      return page
    }
    const page = await open()
    const url = 'http://127.0.0.1:' + server.address().port + '/relay/'
    const click = (name) => page.getByRole('button', { name, exact: true }).click()
    async function download(name) {
      const [file] = await Promise.all([page.waitForEvent('download'), click(name)])
      return readFile(await file.path(), 'utf8')
    }

    await page.goto(url)
    await page.getByText('Up to date', { exact: true }).waitFor()
    await page.getByLabel('Diagram source').fill(markdown)
    await drawn(page)

    await t.test('plays through the last step', async () => {
      await click('Play from start')
      await page.getByRole('button', { name: 'Replay', exact: true }).waitFor({ timeout: 15000 })
      await page.getByText(/Step 2 of 2/).waitFor()
    })

    await t.test('pastes the whole Markdown fence', async () => {
      await click('Copy Markdown')
      await page.getByText('Copied to clipboard', { exact: true }).waitFor()
      assert.equal(await paste(page), markdown)
    })

    await t.test('pastes a link that opens the same drawing', async () => {
      await click('Copy link')
      await page.getByText(/^Link copied\./).waitFor()
      const address = await paste(page)
      assert.ok(address.startsWith(url + '#'), address)
      const linked = await open()
      await linked.goto(address)
      await drawn(linked)
      assert.equal((await linked.getByLabel('Diagram source').inputValue()).trimEnd(), markdown)
    })

    await t.test('downloads the whole Markdown fence', async () => {
      assert.equal(await download('Download Markdown'), markdown)
    })

    await t.test('downloads a sized SVG of the drawing', async () => {
      const svg = await download('Download SVG')
      const drawing = await page.evaluate((text) => {
        const root = new DOMParser().parseFromString(text, 'image/svg+xml').documentElement
        return {
          name: root.localName, namespace: root.namespaceURI,
          width: Number(root.getAttribute('width')), height: Number(root.getAttribute('height')),
          labels: [...root.querySelectorAll('text')].map((el) => el.textContent),
        }
      }, svg)
      assert.equal(drawing.name, 'svg')
      assert.equal(drawing.namespace, 'http://www.w3.org/2000/svg')
      assert.ok(drawing.width > 0 && drawing.height > 0)
      for (const label of ['Parcel', 'Door']) assert.ok(drawing.labels.includes(label), label)
    })
    assert.deepEqual(errors, [])
  })
}
