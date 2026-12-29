/** Opening, replacing and copying linked drafts in the built Playground. */
import assert from 'node:assert/strict'
import { existsSync } from 'node:fs'
import { mkdir, mkdtemp, readFile, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { after, before, test } from 'node:test'
import { deflateRawSync } from 'node:zlib'
import { chromium, firefox, webkit } from 'playwright-core'
import { decodeLink, destinationOf, encodeLink } from '@steamfield/relay/link'
import { examples } from '../scripts/demo/examples.mjs'
import { webServer } from '../scripts/web/server.mjs'
import { value } from './fixtures.mjs'

const server = webServer()
const browsers = new Map()
let url, firefoxHome
before(async () => {
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve))
  url = 'http://127.0.0.1:' + server.address().port + '/relay/'
})
after(async () => {
  await Promise.all([...browsers.values()].map((browser) => browser.close()))
  await new Promise((resolve) => server.close(resolve))
  if (firefoxHome) await rm(firefoxHome, { recursive: true, force: true })
})

const first = '```mermaid\nflowchart LR\nCart --> Invoice\n```\n'
const second = '```mermaid\nflowchart LR\nParcel --> Door\n```\n'
const link = async (markdown) => '#' + value(await encodeLink(markdown))
const source = (page) => page.getByLabel('Diagram source')
const status = (page, state = 'ready') => page.locator(`[data-pg=status][data-state=${state}]`).waitFor()
const hash = (page) => new URL(page.url()).hash
const navigate = (page, fragment) => page.evaluate((next) => { location.hash = next }, fragment)

async function launch(engine) {
  if (engine !== firefox || process.platform !== 'darwin') return engine.launch()
  // Firefox on macOS needs a writable Application Support folder even with a temporary profile.
  firefoxHome = await mkdtemp(join(tmpdir(), 'relay-firefox-'))
  // macOS protects these folders from deletion when it creates them itself.
  for (const folder of ['Library/Application Support', 'Downloads', 'Documents', 'Desktop'])
    await mkdir(join(firefoxHome, folder), { recursive: true })
  return engine.launch({ env: { ...process.env, CFFIXED_USER_HOME: firefoxHome } })
}

async function tab(t, engine = chromium) {
  if (!browsers.has(engine)) browsers.set(engine, await launch(engine))
  const page = await browsers.get(engine).newPage()
  const errors = []
  page.on('pageerror', (error) => {
    // WebKit reports this when a resize takes a second frame. Nothing failed.
    if (!error.message.startsWith('ResizeObserver loop completed')) errors.push(error.message)
  })
  t.after(async () => {
    await page.close()
    assert.deepEqual(errors, [])
  })
  page.setDefaultTimeout(7500)
  return page
}

async function open(t, fragment = '', engine) {
  const page = await tab(t, engine)
  await page.goto(url + fragment)
  await status(page)
  return page
}

/** Holds only the first decompression, so whatever comes next finishes before that link opens. */
async function holdFirstLink(page) {
  await page.addInitScript(() => {
    const Native = window.DecompressionStream
    window.DecompressionStream = class extends Native {
      constructor(format) {
        super(format)
        window.DecompressionStream = Native
        const held = new TransformStream({
          flush() {
            return new Promise((resolve) => { window.releaseLink = resolve })
          },
        })
        return { writable: this.writable, readable: this.readable.pipeThrough(held) }
      }
    }
  })
}

async function drawn(page, markdown, label) {
  await page.locator('[data-pg=article]').getByText(label, { exact: true }).first().waitFor()
  await status(page)
  assert.equal(await source(page).inputValue(), markdown)
}

for (const engine of [chromium, webkit, firefox]) {
  const skip = !process.env.CI && engine !== chromium && !existsSync(engine.executablePath()) && engine.name() + ' not installed'
  test(engine.name() + ' opens a clean linked draft and keeps the address across reload', { skip }, async (t) => {
    const fragment = await link(first)
    const page = await open(t, fragment, engine)
    assert.equal(hash(page), fragment)
    await drawn(page, first, 'Invoice')
    await page.reload()
    await drawn(page, first, 'Invoice')
    assert.equal(hash(page), fragment)
    // An unchanged draft can be replaced without asking to discard edits.
    const dialogs = []
    page.on('dialog', (dialog) => {
      dialogs.push(dialog.type())
      return dialog.accept()
    })
    await navigate(page, await link(second))
    await drawn(page, second, 'Parcel')
    assert.deepEqual(dialogs, [])
  })
}

test('editing the linked draft clears its old address', async (t) => {
  const fragment = await link(first)
  const page = await open(t, fragment)
  assert.equal(hash(page), fragment)
  await source(page).fill(second)
  await drawn(page, second, 'Parcel')
  assert.equal(page.url(), url)
})

test('declining another link preserves edits and accepting it replaces them', async (t) => {
  const page = await open(t, await link(first.replace('Invoice', 'Estimate')))
  await source(page).fill(first)
  await drawn(page, first, 'Invoice')
  const next = await link(second)
  const prompts = []
  page.on('dialog', (dialog) => {
    prompts.push(dialog.type())
    return prompts.length === 1 ? dialog.dismiss() : dialog.accept()
  })
  await navigate(page, next)
  await page.waitForURL(url)
  assert.deepEqual(prompts, ['confirm'])
  assert.equal(await source(page).inputValue(), first)
  await navigate(page, next)
  await drawn(page, second, 'Parcel')
  assert.deepEqual(prompts, ['confirm', 'confirm'])
  assert.equal(hash(page), next)
})

async function cannotOpen(t, fragment, message) {
  const page = await open(t, fragment)
  const notice = page.locator('#notice').getByRole('alert')
  await notice.waitFor()
  assert.equal(await notice.innerText(), message)
  const starter = examples.shop.slice(examples.shop.indexOf('```mermaid'), examples.shop.lastIndexOf('```') + 3)
  assert.equal(await source(page).inputValue(), starter)
  await page.locator('#dismiss').click()
  await source(page).fill(first)
  await drawn(page, first, 'Invoice')
  await navigate(page, fragment)
  await notice.waitFor()
  assert.equal(await notice.innerText(), message)
  assert.equal(await source(page).inputValue(), first)
}

test('damaged and newer links explain how to recover and leave an edited draft alone', async (t) => {
  await cannotOpen(t, '#playground/v1/bad', 'This link is damaged or incomplete. Ask for it again.')
  await cannotOpen(t, '#playground/v2/AAAA', 'This link needs a newer Relay. Open it in the newest Playground.')
})

test('an oversized link suggests asking for the file and leaves an edited draft alone', async (t) => {
  const data = deflateRawSync('x'.repeat(2 * 1024 * 1024 + 1)).toString('base64url')
  await cannotOpen(t, '#playground/v1/' + data,
    'This link holds more than Relay can open. Ask for the Markdown file instead.')
})

async function copied(page) {
  const button = page.locator('[data-pg=link]')
  assert.ok(await button.isVisible(), 'Copy link button is missing')
  assert.equal(await button.innerText(), 'Copy link')
  await button.click()
  const notice = page.locator('[data-pg=notice]')
  await notice.waitFor()
  assert.equal(await notice.innerText(), 'Link copied. It holds the diagrams, not the text around them.')
  const address = await page.evaluate(() => navigator.clipboard.readText())
  const fragment = new URL(address).hash
  assert.equal(address, url + fragment)
  return value(await decodeLink(fragment))
}

test('Copy link includes every diagram and the edit in progress without surrounding prose', async (t) => {
  const page = await open(t)
  await page.context().grantPermissions(['clipboard-write', 'clipboard-read'])
  const markdown = 'Private notes.\n\n' + first + '\nPrivate details.\n\n' + second
  await source(page).fill(markdown)
  await drawn(page, markdown, 'Invoice')
  const all = first + '\n---\n\n' + second
  assert.equal(await copied(page), all)
  await page.getByLabel('Preview contents').selectOption({ label: 'Line 10 · diagram' })
  await page.getByRole('button', { name: 'Edit this view' }).click()
  await status(page)
  const body = await source(page).inputValue()
  assert.match(body, /Parcel/)
  await source(page).fill(body.replace('Parcel', 'Letter'))
  await status(page)
  assert.equal(await copied(page), all.replace('Parcel', 'Letter'))
})

test('Copy link is disabled while drawing, with errors and without diagrams', async (t) => {
  const page = await open(t)
  const button = page.locator('[data-pg=link]')
  assert.ok(await button.isVisible(), 'Copy link button is missing')
  assert.ok(await button.isEnabled())
  // Read the button in the same event turn as the edit, before the drawing can finish.
  const busy = await source(page).evaluate((input, markdown) => {
    input.value = markdown
    input.dispatchEvent(new Event('input', { bubbles: true }))
    const state = document.querySelector('[data-pg=status]').dataset.state
    return [state, document.querySelector('[data-pg=link]').disabled]
  }, first)
  assert.deepEqual(busy, ['busy', true])
  await status(page)
  assert.ok(await button.isEnabled())
  await source(page).fill(first.replace('Invoice', '\n%%@relay 1'))
  await status(page, 'error')
  assert.ok(await button.isDisabled())
  await source(page).fill('Just notes.')
  await status(page)
  assert.ok(await button.isDisabled())
})

test('a second link wins while the first is still loading', async (t) => {
  const page = await tab(t)
  await holdFirstLink(page)
  const fragment = await link(first)
  const next = await link(second)
  await page.goto(url + fragment)
  assert.equal(hash(page), fragment)
  await page.waitForFunction(() => !!window.releaseLink)
  await navigate(page, next)
  await drawn(page, second, 'Parcel')
  await page.evaluate(() => {
    window.releaseLink()
    return new Promise(requestAnimationFrame)
  })
  await drawn(page, second, 'Parcel')
  assert.equal(hash(page), next)
})

test('a linked draft keeps its address through the tabs, Back and Forward', async (t) => {
  const fragment = await link(first)
  const page = await open(t, fragment)
  await page.getByRole('link', { name: 'Playground' }).click()
  assert.equal(hash(page), fragment)
  await page.getByRole('link', { name: 'Read', exact: true }).click()
  await page.waitForURL(url + '#read')
  await page.getByRole('link', { name: 'Playground' }).click()
  await drawn(page, first, 'Invoice')
  assert.equal(hash(page), fragment)
  await page.goBack()
  await page.waitForURL(url + '#read')
  await page.goForward()
  await page.waitForURL(url + fragment)
  assert.equal(await source(page).inputValue(), first)
})

test('cancelling an edit from Read stops a link that is still loading', async (t) => {
  const page = await tab(t)
  await holdFirstLink(page)
  await page.goto(url + '#read')
  await page.getByRole('button', { name: /^Edit/ }).first().click()
  await status(page)
  await navigate(page, await link(second))
  await page.waitForFunction(() => !!window.releaseLink)
  await page.getByRole('button', { name: 'Cancel' }).click()
  await page.waitForURL(url + '#read')
  await page.evaluate(() => {
    window.releaseLink()
    return new Promise(requestAnimationFrame)
  })
  // A draft would have replaced Read well within this second.
  await assert.rejects(page.waitForURL(url + '#v1*', { timeout: 1000 }))
  assert.equal(hash(page), '#read')
  assert.ok(await page.locator('#read').isVisible())
})

const complex = (name) => readFile(new URL(`fixtures/complex-systems/${name}.md`, import.meta.url), 'utf8')
const still = (page) => page.locator('[data-pg=still]')
const notice = (page) => page.locator('[data-pg=notice], #notice-text').filter({ visible: true })
/** Copies the link and returns it with what Playground said. Both engines keep the clipboard to themselves. */
async function copyLink(page) {
  await page.evaluate(() => {
    navigator.clipboard.writeText = async (text) => { window.copied = text }
  })
  await page.getByRole('button', { name: 'Copy link', exact: true }).click()
  await page.waitForFunction(() => window.copied)
  return { hash: new URL(await page.evaluate(() => window.copied)).hash, said: await notice(page).innerText() }
}

test('a link opens on the view and the finished step it names, paused', async (t) => {
  const markdown = await complex('system')
  const page = await open(t, '#' + value(await encodeLink(markdown, { fence: 1, view: 'commerce', step: 'paid' })))
  assert.match(await still(page).innerText(), /^commerce · paid · /)
  await page.getByRole('button', { name: 'Continue' }).or(page.getByRole('button', { name: 'Replay' })).waitFor()
  await navigate(page, '#' + value(await encodeLink(markdown, { fence: 2, view: 'commerce.pay' })))
  await page.waitForFunction(() => document.querySelector('[data-pg=still]').textContent.startsWith('commerce.pay'))
})

test('a link picks the second of two diagrams without names', async (t) => {
  const page = await open(t, '#' + value(await encodeLink(first + '\n---\n\n' + second, { fence: 2 })))
  await page.getByRole('button', { name: 'Edit this view' }).click()
  assert.match(await source(page).inputValue(), /Parcel --> Door/)
})

test('a link to something that isn’t in it opens the diagrams and says what’s missing', async (t) => {
  const page = await open(t, '#' + value(await encodeLink(first, { view: 'shop.orders', step: 'paid' })))
  assert.equal(await source(page).inputValue(), first)
  assert.match(await notice(page).innerText(), /shop\.orders/)
})

test('a copied link opens where the reader is, and says so', async (t) => {
  const page = await open(t, await link(await complex('system')))
  await page.getByRole('button', { name: 'Explore Payments' }).click()
  const { hash: copied, said } = await copyLink(page)
  assert.deepEqual(destinationOf(copied), { fence: 2, view: 'commerce.pay' })
  assert.match(said, /^Link copied\. It opens on Payments\./)
})

test('a copied link counts the diagrams it leaves out and gives their lines', async (t) => {
  const page = await open(t)
  await source(page).fill(await complex('mixed'))
  await status(page)
  const { said } = await copyLink(page)
  assert.match(said, /It holds 1 of 3 diagrams\. Left out: architecture-beta on line 5, C4Context on line 11\./)
})

test('Edit this view opens the diagram a plan led to', async (t) => {
  const page = await open(t)
  await source(page).fill(await complex('rollout'))
  await status(page)
  await page.locator('figure[data-type=gantt] a[data-task=keys]:visible').first().focus()
  await page.keyboard.press('Enter')
  await page.getByRole('button', { name: 'Edit this view' }).click()
  assert.match(await source(page).inputValue(), /^erDiagram/)
})

test('source with an error can still be downloaded as it is', async (t) => {
  const page = await open(t)
  await source(page).fill('```mermaid\nflowchart LR\na --> b[(c)\n%%@relay 1\n```\n')
  await status(page, 'error')
  const [download] = await Promise.all([
    page.waitForEvent('download'), page.getByRole('button', { name: 'Download Markdown' }).click(),
  ])
  assert.equal(await readFile(await download.path(), 'utf8'), '```mermaid\nflowchart LR\na --> b[(c)\n%%@relay 1\n```\n')
})
