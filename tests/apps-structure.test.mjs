/** State, ER and class diagrams, as someone meets them in Playground, Read and VS Code. */
import test, { after, before } from 'node:test'
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync, writeFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { build } from 'esbuild'
import { chromium } from 'playwright-core'
import { compileDocument } from '@steamfield/relay/markdown'
import { prepareDocument } from '@steamfield/relay/publish'
import { webServer } from '../scripts/web/server.mjs'
import { value } from './fixtures.mjs'

const server = webServer()
let browser, url, dir
before(async () => {
  await new Promise((done) => server.listen(0, '127.0.0.1', done))
  url = 'http://127.0.0.1:' + server.address().port + '/relay/'
  browser = await chromium.launch()
  dir = mkdtempSync(join(tmpdir(), 'relay-apps-structure-'))
  const archive = join(dir, 'host.vsix')
  execFileSync(process.execPath, ['apps/vscode/build.mjs', archive])
  execFileSync('unzip', ['-q', archive, '-d', dir])
  mkdirSync(join(dir, 'node_modules/vscode'), { recursive: true })
  writeFileSync(join(dir, 'node_modules/vscode/index.js'), 'module.exports=globalThis.relayEditorTest')
})
after(async () => {
  server.close()
  await browser?.close()
  delete globalThis.relayEditorTest
  if (dir) rmSync(dir, { recursive: true, force: true })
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
  await page.goto(url)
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

const selection = (input) => input.evaluate((el) => [el.selectionStart, el.selectionEnd])

const pasted = [
  {
    name: 'a state diagram',
    source: 'stateDiagram-v2\n  placed : Placed\n  [*] --> placed\n  placed --> paid : card approved',
    shows: ['Placed', 'card approved'],
  },
  {
    name: 'an ER diagram',
    source: '---\ntitle: Pay\n---\nerDiagram\n  buyer ||--o{ parcel : has\n  parcel {\n  int weight\n  }',
    shows: ['buyer', 'parcel', 'weight'],
  },
  {
    name: 'a class diagram',
    source: '%% the code\nclassDiagram\n  class Order {\n    +total() Money\n  }\n  Card ..|> Payment',
    shows: ['Order', 'Card', 'Payment'],
  },
]
for (const { name, source, shows } of pasted)
  test(`Playground draws ${name} pasted bare and copies it with its Relay line at the end`, async (t) => {
    const { page, get, input, wait } = await playground(t)
    await input.fill(source)
    await wait()
    assert.equal(await get('issues').isVisible(), false)
    assert.equal(await get('kind').innerText(), 'Graph')
    for (const words of shows)
      await get('article').locator('svg:visible').getByText(words, { exact: true }).first().waitFor()
    await get('copy').click()
    await get('notice').waitFor()
    const text = await page.evaluate(() => navigator.clipboard.readText())
    assert.equal(text, '```mermaid\n' + source + '\n%%@relay 1\n```')
    const { roots, diagnostics } = value(await prepareDocument(text, { strict: true }))
    assert.deepEqual([roots.length, diagnostics], [1, []])
    assert.equal(await input.inputValue(), source)
  })

for (const [name, source, line, token] of [
  ['a state diagram', 'stateDiagram-v2\n  [*] --> placed\n  state Shipping {\n    packing', 3, '{'],
  ['an ER diagram', 'erDiagram\n  buyer ||--o{ parcel : receives\n  parcel {\n    int\n  }', 5, '}'],
  ['a class diagram', 'classDiagram\n  class Order {\n    +total() Money\n  Order --> Receipt', 2, '{'],
])
  test(`a mistake in ${name} pasted without a fence puts the cursor on its token`, async (t) => {
    const { get, input, wait } = await playground(t)
    await input.fill(source)
    await wait('error')
    await get('issues').getByRole('button', { name: /^Line / }).first().click()
    const [start, end] = await selection(input)
    assert.deepEqual([source.slice(0, start).split('\n').length, source.slice(start, end)], [line, token])
  })

for (const type of ['state', 'er', 'class'])
  test(`the examples have a diagram of the type ${type} that draws cleanly`, async (t) => {
    const { page, get, input, wait } = await playground(t)
    const options = page.locator('#examples option:not([hidden])')
    const keys = await options.evaluateAll((all) => all.map((option) => option.value))
    let found
    for (const key of keys) {
      await page.selectOption('#examples', key)
      const { roots } = value(compileDocument(await input.inputValue()))
      if (!roots.some(({ views }) => views.some((view) => view.type === type))) continue
      found = key
      break
    }
    assert.ok(found, 'none of these has one: ' + keys.join(', '))
    await wait()
    assert.equal(await get('issues').isVisible(), false)
    assert.equal(await get('svg').isEnabled(), true)
  })

/** One file with every type: a flowchart whose parts open to the other four. */
const order = `# How an order is kept

\`\`\`mermaid
flowchart LR
  web[Website] --> api --> bank
  api --> store
  api --> writer
  mermaid api["Order API"] {
    classDiagram
    class Order {
      +total() Money
    }
    Order --> Receipt
  }
  mermaid store["Order store"] {
    erDiagram
    buyer ||--o{ parcel : receives
    parcel {
      int weight
    }
  }
  mermaid writer["Order writer"] {
    stateDiagram-v2
    placed : Placed
    paid : Paid
    [*] --> placed
    placed --> paid : card approved
    %%@relay 1
    %%@step pay "The card is charged"
    %%@send placed -> paid
  }
  mermaid bank["Card provider"] {
    sequenceDiagram
    %%@relay 1
    api->>bank: Charge card
    bank-->>api: Approved
  }

  %%@relay 1
  %%@view shop "Shop"
\`\`\`
`

/** Opens every part, looks for words that only its diagram has, and plays the state story to its end. */
async function tour(page, article) {
  for (const [part, words] of [
    ['Order API', 'Receipt'],
    ['Order store', 'weight'],
    ['Card provider', 'Charge card'],
  ]) {
    await article.getByRole('button', { name: 'Explore ' + part, exact: true }).click()
    await article.locator('svg:visible').getByText(words, { exact: true }).first().waitFor()
    await article.getByRole('button', { name: 'Back to Shop', exact: true }).click()
  }
  await article.getByRole('button', { name: 'Explore Order writer', exact: true }).click()
  await finish(article)
}

/** Plays the open state story until the drawing itself says where the order is. */
async function finish(article) {
  await article.getByRole('button', { name: /^Play( from start)?$/ }).click()
  await article.getByRole('button', { name: 'Pause', exact: true }).waitFor()
  await article.getByRole('button', { name: 'Replay', exact: true }).waitFor({ timeout: 15000 })
  await article.getByText('Now: Paid', { exact: true }).filter({ visible: true }).first().waitFor()
}

test('Read draws a file with all five types and plays its state story', { timeout: 45000 }, async (t) => {
  const page = await blank(t)
  await page.goto(url + '#read')
  await page.locator('#article .read-source').first().waitFor()
  await page.locator('#file')
    .setInputFiles({ name: 'order.md', mimeType: 'text/markdown', buffer: Buffer.from(order) })
  await page.getByText('order.md', { exact: true }).waitFor()
  assert.equal(await page.locator('#issues').innerText(), '')
  await tour(page, page.locator('#article'))
})

test('opening a part in Playground leaves the cursor where it was in the source', async (t) => {
  const { page, get, input, wait } = await playground(t)
  await input.fill('flowchart LR\n  web --> writer\n  mermaid writer["Order writer"] {\n' +
    '    stateDiagram-v2\n    placed --> paid\n  }\n  %%@relay 1\n  %%@view shop "Shop"')
  await wait()
  await input.evaluate((el) => el.setSelectionRange(15, 18))
  await page.getByRole('button', { name: 'Explore Order writer', exact: true }).click()
  await get('still').getByText(/^shop\.writer · /).waitFor()
  assert.deepEqual(await selection(input), [15, 18])
})

/**
 * Opens the packed extension's preview of a document in a real page, under its own CSP.
 *
 * @param panel - The script of the preview, when it isn't the packed one.
 */
async function preview(t, markdown, panel) {
  const origin = 'http://relay-panel.invalid'
  const noop = () => ({ dispose() {} })
  const commands = new Map()
  const page = await blank(t)
  let receive
  const webview = {
    cspSource: origin,
    html: '',
    asWebviewUri: (path) => origin + '/' + path,
    onDidReceiveMessage: (listener) => ((receive = listener), noop()),
    postMessage: (message) => page.evaluate((data) => window.postMessage(data, '*'), message),
  }
  let closed
  const panelHost = {
    active: false, webview, reveal() {},
    dispose: () => closed(), onDidDispose: (cb) => ((closed = cb), noop()),
  }
  const document = {
    uri: 'file:///order.md', fileName: 'order.md', version: 1, isClosed: false, languageId: 'markdown',
    getText: () => markdown, positionAt: (offset) => offset,
  }
  globalThis.relayEditorTest = {
    ColorThemeKind: { Light: 1, HighContrastLight: 4 },
    ViewColumn: { Beside: -2 },
    Uri: { joinPath: (...parts) => parts.join('/') },
    Range: class {},
    CodeActionKind: { QuickFix: 'quickfix' },
    DiagnosticSeverity: { Error: 0, Warning: 1 },
    Diagnostic: class {},
    window: {
      activeTextEditor: { document, selection: { active: 0 } },
      activeColorTheme: { kind: 1 },
      createWebviewPanel: () => panelHost,
      onDidChangeActiveColorTheme: noop,
      onDidChangeActiveTextEditor: noop,
      showErrorMessage: async (message) => assert.fail(message),
    },
    workspace: {
      textDocuments: [],
      getConfiguration: () => ({ get: (key) => ({ columnWidth: 1088 })[key] }),
      onDidChangeConfiguration: noop,
      onDidChangeTextDocument: noop,
      onDidOpenTextDocument: noop,
      onDidCloseTextDocument: noop,
    },
    languages: {
      createDiagnosticCollection: () => ({ ...noop(), set() {}, clear() {} }),
      registerCodeActionsProvider: noop,
      registerRenameProvider: noop,
    },
    commands: { registerCommand: (name, run) => (commands.set(name, run), noop()) },
  }
  const extensionPath = join(dir, 'extension')
  const context = { extensionPath, extensionUri: 'extension', subscriptions: [] }
  t.after(() => {
    for (const item of context.subscriptions.reverse()) item.dispose()
  })
  // A fresh copy of the bundle reads this test's stand-in.
  const require = createRequire(import.meta.url)
  const { main } = JSON.parse(readFileSync(join(extensionPath, 'package.json')))
  for (const path of [join(dir, 'node_modules/vscode/index.js'), join(extensionPath, main)])
    delete require.cache[realpathSync(path)]
  require(join(extensionPath, main)).activate(context)
  await commands.get('relay.openSidePreview')()

  await page.exposeFunction('relayPost', (message) => receive(message))
  await page.addInitScript(() => {
    window.acquireVsCodeApi = () => ({ postMessage: (message) => void window.relayPost(message) })
    window.addEventListener('message', ({ data }) => data.op === 'render' && (window.relayDrawing = data))
  })
  await page.route(origin + '/**', async (route) => {
    const { pathname } = new URL(route.request().url())
    if (pathname === '/') return route.fulfill({ contentType: 'text/html', body: webview.html })
    if (panel && pathname.endsWith('.js')) return route.fulfill({ body: panel })
    return route.fulfill({ path: join(dir, pathname) })
  })
  await page.goto(origin + '/')
  await page.locator('main figure').first().waitFor()
  return page
}

test('the VS Code preview draws all five types and plays the state story', { timeout: 45000 }, async (t) => {
  const page = await preview(t, order)
  assert.equal(await page.locator('#errors').innerText(), '')
  await tour(page, page.locator('main'))
})

/** The preview's own script, where the code that plays a state diagram fails as it loads. */
async function panelWithoutStates() {
  const { exports } = JSON.parse(readFileSync('package.json'))
  let blocked = 0
  const { outputFiles } = await build({
    entryPoints: ['apps/vscode/src/panel.mjs'], outfile: 'panel.js', write: false,
    bundle: true, platform: 'browser', target: 'es2023', format: 'iife', loader: { '.woff2': 'file' },
    plugins: [{
      name: 'blocked-state-player',
      setup(ctx) {
        ctx.onResolve({ filter: /^@steamfield\/relay\// }, ({ path }) => ({
          path: resolve(exports[path.replace('@steamfield/relay', '.')]),
        }))
        ctx.onLoad({ filter: /dist\/player\/state\.js$/ }, () => {
          blocked++
          return { contents: 'export const state = undefined\nthrow new Error("blocked")' }
        })
      },
    }],
  })
  assert.equal(blocked, 1, 'the preview no longer loads this file')
  return outputFiles.find(({ path }) => path.endsWith('.js')).text
}

test('the VS Code preview plays a flowchart when states fail to load', { timeout: 30000 }, async (t) => {
  const story = (header, a, b) =>
    '```mermaid\n' + header + `\n${a} --> ${b}\n%%@relay 1\n%%@step pay "Pay"\n%%@send ${a} -> ${b}\n` + '```\n'
  const markdown = story('stateDiagram-v2', 'placed', 'paid') + '\n' + story('flowchart LR', 'shop', 'bank')
  const page = await preview(t, markdown, await panelWithoutStates())
  const [states, flowchart] = [page.locator('main figure').nth(0), page.locator('main figure').nth(1)]
  await flowchart.getByRole('button', { name: /^Play( from start)?$/ }).click()
  await flowchart.getByRole('button', { name: 'Replay', exact: true }).waitFor({ timeout: 15000 })
  assert.equal(await page.getByRole('button', { name: 'Export SVG' }).isEnabled(), true)
  // The other one keeps its drawing, and the preview says why it doesn't play.
  assert.equal(await states.locator('svg').filter({ visible: true }).count(), 1)
  assert.equal(await states.getByRole('button', { name: /^Play/ }).count(), 0)
  assert.match(await page.locator('body').innerText(), /Could not load .*\bstate\b/)
})

test('the VS Code preview stays on a step that an edit interrupts', { timeout: 30000 }, async (t) => {
  const markdown = '```mermaid\nflowchart LR\nshop --> bank\nbank --> store\n%%@relay 1\n%%@view pay "Pay"\n' +
    '%%@step ask "Ask"\n%%@send shop -> bank\n%%@step keep "Keep"\n%%@send bank -> store\n```\n'
  const page = await preview(t, markdown)
  await page.getByRole('button', { name: 'Keep', exact: true }).click()
  await page.getByText(/^Playing · Step 2 of 2$/).waitFor()
  // Each key pressed announces an update, and the last one is drawn.
  await page.evaluate(() => {
    for (const message of [{ op: 'pending' }, { op: 'pending' }, window.relayDrawing]) window.postMessage(message, '*')
  })
  await page.getByText(/^Paused · Step \d of 2$/).waitFor()
  await page.locator('#save:enabled').waitFor()
  assert.equal(await page.locator('#target').innerText(), 'pay · keep')
})
