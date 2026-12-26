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

/** Opens the preview, and returns how VS Code changes its text. Like VS Code, that takes every drawing off the page. */
async function preview(t, markdown, options) {
  const editor = launch(t, { markdown, ...options })
  const html = engine(editor)
  const page = await browser.newPage({ viewport: { width: 700, height: 900 } })
  t.after(() => page.close())
  const errors = []
  page.on('pageerror', (error) => errors.push(error.message))
  page.on('console', (message) => message.type() === 'error' && errors.push(message.text()))
  const read = (path) => readFileSync(join(extensionPath, path), 'utf8')
  const [script] = manifest.contributes['markdown.previewScripts']
  const [style] = manifest.contributes['markdown.previewStyles']
  await page.route('https://preview.test/**', (route) => {
    const { pathname } = new URL(route.request().url())
    if (pathname === '/script.js') return route.fulfill({ contentType: 'text/javascript', body: read(script) })
    if (pathname === '/style.css') return route.fulfill({ contentType: 'text/css', body: read(style) })
    return route.fulfill({
      contentType: 'text/html',
      body: `<!DOCTYPE html><meta charset="utf-8"><meta http-equiv="Content-Security-Policy" content="default-src 'none'; img-src 'self' data:; script-src 'nonce-n'; style-src 'self' 'unsafe-inline'"><link rel="stylesheet" href="/style.css"><body class="vscode-light" data-vscode-theme-kind="vscode-light"><div class="markdown-body">${html(markdown)}</div><script async nonce="n" src="/script.js"></script>`,
    })
  })
  await page.goto('https://preview.test/')
  return {
    editor,
    page,
    errors,
    figures: page.locator('.markdown-body figure'),
    update: (next) =>
      page.evaluate((content) => {
        document.querySelector('.markdown-body').innerHTML = content
        window.dispatchEvent(new CustomEvent('vscode.markdown.updateContent'))
        // What a person sees before the next drawing is ready.
        return document.querySelectorAll('.markdown-body figure').length
      }, html(next)),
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

test('an edit elsewhere lets a story play on', async (t) => {
  const { page, update } = await preview(t, story + '\n' + plain)
  await page.getByRole('button', { name: 'Play from start' }).click()
  await page.getByRole('button', { name: 'Pause' }).waitFor()
  await update('Before.\n\n' + story + '\n' + plain.replace('Customer', 'Buyer'))
  await drawn(page, 'Buyer')
  await page.getByText('Complete · Step 3 of 3').waitFor()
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

test('a plan leads to the part it changes in another diagram, also after an edit', async (t) => {
  const plan = readFileSync('Examples/plan.md', 'utf8')
  const { page, update } = await preview(t, plan)
  await page.locator('.relay-row[data-task=retries]').first().waitFor()
  await update('First.\n\n' + plan)
  await page.locator('.relay-row[data-task=retries]').first().click()
  await page.getByText('From the plan').or(page.locator('.relay-visit')).first().waitFor()
})

test('the drawings follow the editor’s theme', async (t) => {
  const { page } = await preview(t, plain)
  await page.locator('figure[data-theme=light]').waitFor()
  await page.evaluate(() => (document.body.dataset.vscodeThemeKind = 'vscode-high-contrast'))
  await page.locator('figure[data-theme=dark]').waitFor()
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
