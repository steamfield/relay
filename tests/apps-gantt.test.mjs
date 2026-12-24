/** A plan, as someone meets it in Playground and Read: pasted, among the examples, and opened on a phone. */
import test, { after, before } from 'node:test'
import assert from 'node:assert/strict'
import { chromium } from 'playwright-core'
import { prepareDocument } from '@steamfield/relay/publish'
import { webServer } from '../scripts/web/server.mjs'
import { value } from './fixtures.mjs'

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

/** A page that fails its test on any script error. */
async function blank(t, options) {
  const page = await browser.newPage({ viewport: { width: 1280, height: 900 }, ...options })
  const errors = []
  page.on('pageerror', (error) => errors.push(error.message))
  t.after(async () => {
    await page.close()
    assert.deepEqual(errors, [])
  })
  page.setDefaultTimeout(7500)
  return page
}

async function playground(t) {
  const page = await blank(t, { permissions: ['clipboard-write', 'clipboard-read'] })
  await page.goto(url + '#playground')
  const get = (name) => page.locator('[data-pg=' + name + ']')
  /** Waits for the update to end. Typing marks it busy at once. */
  const wait = async (state = 'ready') => {
    const status = page.locator('.pg-foot').locator('[data-state=ready],[data-state=error]')
    await status.waitFor({ state: 'attached' })
    assert.equal(await status.getAttribute('data-state'), state, await get('issues').innerText())
  }
  await wait()
  return { page, get, wait, input: get('input') }
}

const bare = ['gantt', '  dateFormat YYYY-MM-DD', '  section Kitchen',
  '  Order the oven :oven, 2027-03-01, 3d', '  Fit the oven :fit, after oven, 2d']
for (const [name, eol] of [['LF', '\n'], ['CRLF', '\r\n']])
  test(`Playground draws a plan pasted bare with ${name} lines and copies one fence that draws`, async (t) => {
    const { page, get, input, wait } = await playground(t)
    // A real paste, because filling the field would lose the CRLF before Playground sees it.
    await page.evaluate((text) => navigator.clipboard.writeText(text), bare.join(eol))
    await input.focus()
    await page.keyboard.press('ControlOrMeta+A')
    await page.keyboard.press('ControlOrMeta+V')
    await wait()
    assert.equal(await input.inputValue(), bare.join('\n'))
    assert.equal(await get('issues').isVisible(), false)
    for (const words of ['Kitchen', 'Order the oven', 'Fit the oven'])
      await get('article').locator('svg:visible').getByText(words, { exact: true }).first().waitFor()
    await get('copy').click()
    await get('notice').waitFor()
    const text = await page.evaluate(() => navigator.clipboard.readText())
    assert.equal(text, ['```mermaid', ...bare, '%%@relay 1', '```'].join(eol))
    const { roots, diagnostics } = value(await prepareDocument(text, { strict: true }))
    assert.deepEqual([roots.length, diagnostics], [1, []])
  })

test('a wrong date in a plan pasted without a fence puts the cursor on that date', async (t) => {
  const { get, input, wait } = await playground(t)
  await input.fill('gantt\n  dateFormat DD-MM-YYYY\n  Order the oven :oven, 01-03-2027, 3d\n' +
    '  Fit the oven :fit, 2027-03-20, 2d')
  await wait('error')
  await get('issues').getByRole('button', { name: /^Line / }).first().click()
  assert.deepEqual(
    await input.evaluate((el) => [
      el.value.slice(0, el.selectionStart).split('\n').length,
      el.value.slice(el.selectionStart, el.selectionEnd),
    ]),
    [4, '2027-03-20'],
  )
})

test('Playground colors gantt and the section that starts a line, not the word in a name or in prose', async (t) => {
  const { get, input, wait } = await playground(t)
  await input.fill('The first section of the work.\n\n```mermaid\ngantt\n  dateFormat YYYY-MM-DD\n' +
    '  section Kitchen\n  Paint a section :paint, 2027-03-01, 3d\n  %%@relay 1\n```')
  await wait()
  const colored = await get('colors').evaluate((pre) => {
    const color = (element) => getComputedStyle(element).color
    const texts = document.createTreeWalker(pre, NodeFilter.SHOW_TEXT)
    const found = []
    while (texts.nextNode()) {
      const { parentElement, data } = texts.currentNode
      if (color(parentElement) !== color(pre)) found.push(data.trim())
    }
    return found
  })
  assert.deepEqual(colored, ['```mermaid', 'gantt', 'section', '%%@relay', '```'])
})

const provider = 'Move to the new card provider'
const row = provider + ', changes Payments and Card provider'

/** Waits until the link over a task's row has the focus, which is where every way to a task ends. */
const atTask = (page) =>
  page.waitForFunction((name) => document.activeElement.getAttribute('aria-label') === name, row)

/** Follows the task to the shop and takes the button back. `press` is `click` or `tap`. */
async function thereAndBack(page, article, press) {
  // The plan is drawn before the rest of the document is, and leads nowhere until then.
  await article.getByRole('link', { name: row, exact: true }).waitFor()
  await article.locator('svg:visible').getByText(provider, { exact: true }).first()[press]()
  await article.getByRole('status')
    .filter({ hasText: provider + ' changes Payments and Card provider, 11 to 22 January' }).waitFor()
  const back = article.getByRole('button', { name: 'Return to Checkout rebuild', exact: true })
  await back[press]()
  await atTask(page)
  assert.equal(await back.count(), 0)
}

/** Opens the plan from the menu of examples. */
async function example(t) {
  const app = await playground(t)
  const label = 'Gantt chart · What changes in the shop, and when'
  const labels = await app.page.locator('#examples option:not([hidden])').allTextContents()
  assert.ok(labels.includes(label), 'the menu has only: ' + labels.join(', '))
  await app.page.selectOption('#examples', { label })
  await app.wait()
  return app
}

test('the examples have a plan that draws cleanly, and its task leads to the shop and back', async (t) => {
  const { page, get } = await example(t)
  assert.equal(await get('issues').isVisible(), false)
  assert.equal(await get('svg').isEnabled(), true)
  await thereAndBack(page, get('article'), 'click')
})

test('in the example, the line below the shop leads to the task', async (t) => {
  const { page, get } = await example(t)
  await get('article').getByRole('link', { name: provider, exact: true }).click()
  await atTask(page)
})

test('Read opens a file with a plan on a phone, and its task leads to the shop and back', async (t) => {
  const page = await blank(t, { viewport: { width: 375, height: 800 }, hasTouch: true })
  await page.goto(url + '#read')
  await page.locator('#article .read-source').first().waitFor()
  await page.locator('#file').setInputFiles('Examples/plan.md')
  await page.getByText('plan.md', { exact: true }).waitFor()
  assert.equal(await page.locator('#issues').innerText(), '')
  await thereAndBack(page, page.locator('#article'), 'tap')
})
