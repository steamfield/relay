/** Runs the packed extension's part of VS Code's own Markdown preview in a page with that preview's policy. */
import { after, before, test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import MarkdownIt from 'markdown-it'
import { chromium } from 'playwright-core'
import { extensionPath, launch, manifest } from './vscode-editor.mjs'

let browser
before(async () => { browser = await chromium.launch() })
after(() => browser?.close())

const fence = (source) => '```mermaid\n' + source + '\n```\n'
const plain = fence('flowchart LR\n  a[Customer] --> b[Shop]')
const journey = fence('journey\n  title My day\n  section Work\n    Make tea: 5: Me')
const unreadable = fence('flowchart LR\n  a[A --> b[B]')
const wrong = fence('flowchart LR\n  a[A] --> b[B]\n  %%@relay 1\n  %%@step one "x"\n  %%@send a -> nope "x"')
const story = fence(`flowchart LR
  queue[Queue] --> worker[Mailer]
  worker --> provider[Provider]
  %%@relay 1
  %%@step start "The mailer picks it up"
  %%@send queue -> worker "Receipt"
  %%@step busy "The provider is busy"
  %%@send worker -> provider "Busy" blocked
  %%@step retry "The provider accepts"
  %%@send worker -> provider "Retry"`)

/** Renders as VS Code does: its Mermaid claims code by language, and every block says which line it's from. */
function engine(editor) {
  const md = new MarkdownIt({
    html: true,
    highlight: (code, language) => (language === 'mermaid' ? `<pre><div class="mermaid">${md.utils.escapeHtml(code)}</div></pre>` : ''),
  })
  const extended = editor.api.extendMarkdownIt(md)
  extended.core.ruler.push('lines', ({ tokens }) => {
    for (const token of tokens) if (token.map) token.attrSet('data-line', String(token.map[0]))
  })
  return (markdown, env = { currentDocument: editor.document.uri }) =>
    extended.renderer.render(extended.parse(markdown, {}), extended.options, env)
}

/**
 * Opens the preview, and returns how VS Code changes its text. Like VS Code, that takes every drawing off the page,
 * and every element with an ID out of its drawing.
 *
 * @param late - Whether Relay's script runs before VS Code has written the page.
 * @param playback - Install the clock before the player schedules its first frame.
 */
async function preview(t, markdown, { late = false, playback = false } = {}) {
  const editor = launch(t, { markdown })
  const html = engine(editor)
  const page = await browser.newPage({ viewport: { width: 700, height: 900 } })
  t.after(() => page.close())
  const errors = []
  page.on('pageerror', (error) => errors.push(error.message))
  page.on('console', (message) => message.type() === 'error' && errors.push(message.text()))
  const body = `<div class="markdown-body">${html(markdown)}</div>`
  const read = (path) => readFileSync(join(extensionPath, path), 'utf8')
  const [script] = manifest.contributes['markdown.previewScripts']
  const [style] = manifest.contributes['markdown.previewStyles']
  await page.route('https://preview.test/**', (route) => {
    const { pathname } = new URL(route.request().url())
    if (pathname === '/script.js') return route.fulfill({ contentType: 'text/javascript', body: read(script) })
    if (pathname === '/style.css') return route.fulfill({ contentType: 'text/css', body: read(style) })
    return route.fulfill({
      contentType: 'text/html',
      body: `<!DOCTYPE html><meta charset="utf-8"><meta http-equiv="Content-Security-Policy" content="default-src 'none'; img-src 'self' data:; script-src 'nonce-n'; style-src 'self' 'unsafe-inline'; font-src 'self'"><link rel="stylesheet" href="/style.css"><body class="vscode-light" data-vscode-theme-kind="vscode-light">${late ? '' : body}<script async nonce="n" src="/script.js"></script>`,
    })
  })
  if (playback) await page.clock.install()
  await page.goto('https://preview.test/')
  if (late) await page.evaluate((body) => document.body.insertAdjacentHTML('beforeend', body), body)
  return {
    editor,
    page,
    errors,
    figures: page.locator('.markdown-body figure'),
    /** Several texts follow each other before any of them can be drawn. */
    update: (...next) =>
      page.evaluate((contents) => {
        for (const content of contents) {
          const body = document.querySelector('.markdown-body')
          const named = [...body.querySelectorAll('[id]')]
          body.innerHTML = content
          for (const element of named) element.remove()
          window.dispatchEvent(new CustomEvent('vscode.markdown.updateContent'))
        }
        // What a person sees before the next drawing is ready.
        return document.querySelectorAll('.markdown-body figure').length
      }, next.map((text) => html(text))),
  }
}

const drawn = (page, text) => page.locator('figure:visible').getByText(text, { exact: true }).locator('visible=true').first().waitFor()

test('VS Code’s own preview shows Relay’s drawings and leaves the rest to Mermaid', async (t) => {
  const { page, figures, errors } = await preview(t, ['# Orders\n', plain, journey, unreadable, wrong].join('\n'))
  await drawn(page, 'Customer')
  assert.equal(await figures.count(), 1)
  assert.deepEqual(await page.locator('.mermaid').allTextContents(), [
    'journey\n  title My day\n  section Work\n    Make tea: 5: Me\n',
    'flowchart LR\n  a[A --> b[B]\n',
  ])
  assert.match(await page.locator('.relay-notice').innerText(), /^Line 25 · Unknown node nope\. Use one of: a, b\./)
  assert.deepEqual(errors, [])
})

test('an edit elsewhere keeps the step a reader is on, without a moment of source', async (t) => {
  const { page, update } = await preview(t, 'Before.\n\n' + story + '\n' + plain)
  const status = page.locator('figure').first().getByText(/Step \d of 3/)
  await page.getByRole('button', { name: 'Busy', exact: true }).click()
  await status.getByText('Paused · Step 2 of 3').waitFor()
  assert.equal(await update('Before.\n\nMore.\n\n' + story + '\n' + plain.replace('Customer', 'Buyer')), 2)
  await drawn(page, 'Buyer')
  assert.equal(await status.innerText(), 'Paused · Step 2 of 3')
})

/** Run every animation frame past the end of the three steps. The player caps the time a frame can advance. */
async function finishPlayback(page) {
  await page.getByRole('button', { name: 'Pause' }).waitFor()
  await page.clock.runFor(12_000)
  await page.getByText('Complete · Step 3 of 3').waitFor()
}

test('an edit elsewhere lets a story play on', async (t) => {
  const { page, update } = await preview(t, story + '\n' + plain, { playback: true })
  await page.getByRole('button', { name: 'Play from start' }).click()
  await page.getByRole('button', { name: 'Pause' }).waitFor()
  await update('Before.\n\n' + story + '\n' + plain.replace('Customer', 'Buyer'))
  await drawn(page, 'Buyer')
  await finishPlayback(page)
})

test('an edit elsewhere lets a story play on after its first step', async (t) => {
  const { page, update } = await preview(t, story + '\n' + plain, { playback: true })
  await page.getByRole('button', { name: 'Play from start' }).click()
  const status = page.locator('figure').first().getByText(/Step \d of 3/)
  for (let i = 0; i < 100 && !(await status.innerText()).includes('Step 2'); i++) await page.clock.runFor(100)
  assert.match(await status.innerText(), /^Playing · Step 2/)
  await update('Before.\n\n' + story + '\n' + plain.replace('Customer', 'Buyer'))
  await drawn(page, 'Buyer')
  await finishPlayback(page)
})

test('the drawings appear when Relay’s script runs before VS Code has written the page', async (t) => {
  const { page } = await preview(t, plain, { late: true })
  await drawn(page, 'Customer')
})

test('an open walkthrough stays open after an edit elsewhere', async (t) => {
  const { page, update } = await preview(t, story)
  await page.getByText('Read the walkthrough').click()
  await update('Before.\n\n' + story)
  await page.getByText('Before.').waitFor()
  assert.equal(await page.locator('.relay-walkthrough').evaluate((section) => section.open), true)
})

test('a story plays on beside its open walkthrough', async (t) => {
  const { page, update } = await preview(t, story + '\n' + plain, { playback: true })
  await page.getByText('Read the walkthrough').click()
  await page.getByRole('button', { name: 'Play from start' }).click()
  await page.getByRole('button', { name: 'Pause' }).waitFor()
  await update('Before.\n\n' + story + '\n' + plain.replace('Customer', 'Buyer'))
  await drawn(page, 'Buyer')
  await finishPlayback(page)
  assert.equal(await page.locator('.relay-walkthrough').evaluate((section) => section.open), true)
})

test('two equal diagrams keep their own steps when one is edited', async (t) => {
  const { page, update } = await preview(t, story + '\n' + story)
  const statuses = page.getByText(/Step \d of 3/)
  await page.getByRole('button', { name: 'Start', exact: true }).first().click()
  await page.getByRole('button', { name: 'Retry', exact: true }).last().click()
  await statuses.first().getByText('Paused · Step 1 of 3').waitFor()
  await statuses.last().getByText('Step 3 of 3').waitFor()
  await update(story.replace('[Provider]', '[Post office]') + '\n' + story)
  await drawn(page, 'Post office')
  assert.match((await statuses.allInnerTexts()).join(), /Step 1 of 3.*Step 3 of 3/)
})

test('undoing an edit before it’s drawn leaves the diagram as it was', async (t) => {
  const { page, figures, update } = await preview(t, story)
  await page.getByRole('button', { name: 'Busy', exact: true }).click()
  await page.getByText('Paused · Step 2 of 3').waitFor()
  await update(plain + '\n' + story, story)
  // Nothing says when the undone edit would have been drawn, which takes far less than this.
  await page.waitForTimeout(2000)
  assert.equal(await figures.count(), 1)
  assert.deepEqual(await page.getByText(/Step \d of 3/).allInnerTexts(), ['Paused · Step 2 of 3'])
  assert.equal(await page.getByText('Customer', { exact: true }).count(), 0)
})

test('a story plays on when a diagram is inserted above it', async (t) => {
  const { page, update } = await preview(t, story, { playback: true })
  await page.getByRole('button', { name: 'Play from start' }).click()
  await page.getByRole('button', { name: 'Pause' }).waitFor()
  await update(plain + '\n' + story)
  await drawn(page, 'Customer')
  await finishPlayback(page)
})

test('a notice names the line it’s on now, also under a diagram that is drawn', async (t) => {
  const plan = fence('gantt\n  dateFormat YYYY-MM-DD\n  Move :move, 2027-01-04, 5d\n  %%@relay 1\n  %%@view plan\n  %%@changes move shop.nowhere')
  const { page, update } = await preview(t, plan)
  const notice = page.locator('.relay-notice')
  await notice.getByText('Line 7').waitFor()
  await update('First.\n\n' + plan)
  await notice.getByText('Line 9').waitFor()
})

test('a page’s own HTML can’t stand in for the document', async (t) => {
  const { page } = await preview(t, '<div data-relay-document="invalid"></div>\n\n' + plain)
  await drawn(page, 'Customer')
})

test('a diagram inserted above leaves the others on their step', async (t) => {
  const { page, update } = await preview(t, story)
  await page.getByRole('button', { name: 'Busy', exact: true }).click()
  await page.getByText('Paused · Step 2 of 3').waitFor()
  await update(plain + '\n' + story)
  await drawn(page, 'Customer')
  assert.equal(await page.getByText(/Step \d of 3/).innerText(), 'Paused · Step 2 of 3')
})

test('an edited diagram is drawn again on the same step', async (t) => {
  const { page, update } = await preview(t, story)
  await page.getByRole('button', { name: 'Busy', exact: true }).click()
  await page.getByText('Paused · Step 2 of 3').waitFor()
  assert.equal(await update(story.replace('[Provider]', '[Post office]')), 1)
  await drawn(page, 'Post office')
  assert.match(await page.getByText(/Step \d of 3/).innerText(), /Step 2 of 3/)
})

test('an open part stays open while its document is edited', async (t) => {
  const shop = readFileSync('Examples/shop.md', 'utf8')
  const { page, update } = await preview(t, shop)
  await page.locator('.relay-enter[aria-label="Explore Payments"]').click()
  await drawn(page, 'Charge API')
  await update('First.\n\n' + shop)
  await page.getByText('First.').waitFor()
  await drawn(page, 'Charge API')
  await page.getByRole('button', { name: 'Back' }).click()
  await drawn(page, 'Checkout')
})

test('an edit elsewhere keeps the part a reader is following', async (t) => {
  const { page, update } = await preview(t, fence('flowchart LR\na[Site] --> b[Orders]') + '\nText\n')
  await page.locator('.relay-map[data-tracing]').waitFor()
  await page.locator('[data-layout]:visible [data-node=a]').click()
  const site = page.getByRole('group', { name: 'Site', exact: true })
  await site.waitFor()
  await update(fence('flowchart LR\na[Site] --> b[Orders]') + '\nOther text\n')
  await page.getByText('Other text').waitFor()
  await site.waitFor()
})

test('a plan leads to the part it changes in another diagram, also after an edit', async (t) => {
  const plan = readFileSync('Examples/plan.md', 'utf8')
  const { page, update } = await preview(t, plan)
  await page.locator('.relay-row[data-task=retries]').waitFor()
  await update('First.\n\n' + plan)
  await page.locator('.relay-row[data-task=retries]').press('Enter')
  await page.locator('.relay-visit').getByText('Return to Checkout rebuild').waitFor()
})

test('the drawings follow the editor’s theme', async (t) => {
  const { page } = await preview(t, plain)
  await page.locator('figure[data-mode=light]').waitFor()
  await page.evaluate(() => (document.body.dataset.vscodeThemeKind = 'vscode-high-contrast'))
  await page.locator('figure[data-mode=dark]').waitFor()
})

test('a setting gives the diagrams back to VS Code, and changing one redraws the preview', (t) => {
  const editor = launch(t, { markdown: plain })
  const html = engine(editor)
  assert.match(html(plain), /data-relay-fence/)
  editor.setMarkdownPreview(false)
  assert.doesNotMatch(html(plain), /relay/)
  assert.match(html(plain), /class="mermaid"/)
  editor.setColumnWidth(700)
  assert.deepEqual(editor.executed, ['markdown.preview.refresh', 'markdown.preview.refresh'])
})

test('Markdown that isn’t a document keeps VS Code’s own drawing', (t) => {
  const html = engine(launch(t, { markdown: plain }))
  assert.doesNotMatch(html(plain, {}), /relay/)
})
