/** Sequences, colors and diagrams inside a part, as someone meets them in Playground, Read and VS Code. */
import test, { after, before } from 'node:test'
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync, writeFileSync } from 'node:fs'
import { readFile } from 'node:fs/promises'
import { createRequire } from 'node:module'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { chromium } from 'playwright-core'
import { prepareDocument } from 'relay-diagrams/publish'
import { renderSvg } from 'relay-diagrams/render'
import { webServer } from '../scripts/web/server.mjs'
import { document as read, value } from './fixtures.mjs'

const checkout = read('Examples/checkout')
const inside = read('Examples/inside')
const notDrawn = /(?:doesn|can)[’']t draw/

const server = webServer()
let browser, url, dir, extensionPath, manifest
before(async () => {
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve))
  url = 'http://127.0.0.1:' + server.address().port + '/relay/'
  browser = await chromium.launch()
  dir = mkdtempSync(join(tmpdir(), 'relay-apps-sequence-'))
  extensionPath = join(dir, 'extension')
  const archive = join(dir, 'host.vsix')
  execFileSync(process.execPath, ['apps/vscode/build.mjs', archive])
  execFileSync('unzip', ['-q', archive, '-d', dir])
  manifest = JSON.parse(readFileSync(join(extensionPath, 'package.json')))
  mkdirSync(join(dir, 'node_modules/vscode'), { recursive: true })
  writeFileSync(join(dir, 'node_modules/vscode/index.js'), 'module.exports=globalThis.relayEditorTest')
})
after(async () => {
  server.close()
  await browser?.close()
  delete globalThis.relayEditorTest
  if (dir) rmSync(dir, { recursive: true, force: true })
})

async function open(t, hash) {
  const page = await browser.newPage({
    viewport: { width: 1280, height: 820 },
    permissions: ['clipboard-write', 'clipboard-read'],
  })
  const errors = []
  page.on('pageerror', (error) => errors.push(error.message))
  t.after(async () => {
    await page.close()
    assert.deepEqual(errors, [])
  })
  page.setDefaultTimeout(7500)
  await page.goto(url + hash)
  return page
}

async function playground(t) {
  const page = await open(t, '#playground')
  const get = (name) => page.locator('[data-pg=' + name + ']')
  /** Waits for the update to end. Typing marks it busy at once. */
  const wait = async (state = 'ready') => {
    const status = page.locator('.pg-foot').locator('[data-state=ready],[data-state=error]')
    await status.waitFor({ state: 'attached' })
    assert.equal(await status.getAttribute('data-state'), state, await get('issues').innerText())
  }
  await wait()
  return {
    page,
    get,
    wait,
    async put(source, state) {
      await get('input').fill(source)
      await wait(state)
    },
    async copied(control) {
      await control.click()
      await get('notice').waitFor()
      return page.evaluate(() => navigator.clipboard.readText())
    },
    /** Follows the first problem to the source, and gives the line and the text it marks. */
    async marked() {
      await get('issues').getByRole('button', { name: /^Line / }).first().click()
      return get('input').evaluate((input) => [
        input.value.slice(0, input.selectionStart).split('\n').length,
        input.value.slice(input.selectionStart, input.selectionEnd),
      ])
    },
    /** The line the cursor is on, once it is the expected one or has had time to move. */
    async cursorReaches(expected) {
      const line = () => {
        const input = document.querySelector('[data-pg=input]')
        const start = input.value.lastIndexOf('\n', input.selectionStart - 1) + 1
        return input.value.slice(start).split('\n')[0].trim()
      }
      await page
        .waitForFunction((expected) => {
          const input = document.querySelector('[data-pg=input]')
          const start = input.value.lastIndexOf('\n', input.selectionStart - 1) + 1
          return input.value.slice(start).split('\n')[0].trim() === expected
        }, expected, { timeout: 3000 })
        .catch((error) => {
          if (error.name !== 'TimeoutError') throw error
        })
      assert.equal(await page.evaluate(line), expected)
    },
  }
}

/** Presses Play on the open figure and waits until its time moves past the first second. */
async function plays(page) {
  await page.getByRole('button', { name: /^Play( from start)?$/ }).click()
  await page.getByRole('button', { name: 'Pause', exact: true }).waitFor()
  await page.waitForFunction(() => {
    const slider = [...document.querySelectorAll('input[type=range]')].find((el) => el.offsetWidth)
    return slider?.valueAsNumber > 1000
  })
}

const pay = 'sequenceDiagram\n  participant a as Shop\n  a->>b: Pay'

for (const [name, source] of [
  ['without a fence', pay],
  ['with front matter', '---\ntitle: Paying\n---\n' + pay],
  ['with %% lines above it', '%% how a customer pays\n%% second note\n' + pay],
])
  test('Playground draws a sequence pasted ' + name + ' and copies it as it was written', async (t) => {
    const { get, put, copied } = await playground(t)
    await put(source)
    assert.match(await get('article').innerText(), /Shop → b: Pay/)
    assert.equal(await get('issues').isVisible(), false)
    assert.equal(await copied(get('copy')), '```mermaid\n' + source + '\n%%@relay 1\n```')
    assert.equal(await get('input').inputValue(), source)
  })

test('Playground says Relay doesn’t draw a pasted pie chart yet and keeps its text', async (t) => {
  const { get } = await playground(t)
  const pie = 'pie title Pets\n  "Dogs" : 386\n  "Cats" : 85'
  await get('input').fill(pie)
  await get('article').getByText('"Dogs" : 386').waitFor()
  assert.match(await get('issues').innerText(), notDrawn)
  assert.equal(await get('input').inputValue(), pie)
})

test('an empty paste asks for text and leaves no old drawing to export', async (t) => {
  const { get, put } = await playground(t)
  await put(pay)
  await put('', 'error')
  assert.match(await get('issues').innerText(), /Paste a complete UTF-8 document/)
  assert.equal(await get('article').isVisible(), false)
  assert.equal(await get('copy').isDisabled(), true)
  assert.equal(await get('svg').isDisabled(), true)
})

for (const [name, rest, expected] of [
  ['a message', '\n  b->>a', [4, 'a']],
  ['a branch', '\n  alt Approved\n  b-->>a: Yes', [4, 'alt Approved']],
])
  test('a pasted sequence cut off inside ' + name + ' is marked where it breaks', async (t) => {
    const { get, marked, put } = await playground(t)
    await put(pay + rest, 'error')
    assert.equal(await get('kind').innerText(), 'Graph')
    assert.deepEqual(await marked(), expected)
  })

for (const [name, source, expected] of [
  [
    'inside a part',
    inside.replace('    web->>orders: Place order', '    web->>orders: Place order\n    %%@state strpe waiting "Soon"'),
    [12, 'strpe'],
  ],
  ['between two messages', checkout.replace('%%@state payments done', '%%@state paymnts done'), [30, 'paymnts']],
])
  test('a mistake in a command ' + name + ' is marked at its own token', async (t) => {
    const { marked, put } = await playground(t)
    await put(source, 'error')
    assert.deepEqual(await marked(), expected)
  })

const steps = [
  'sequenceDiagram',
  '  %%@relay 1',
  '  participant shop as Shop front',
  '  participant bank as Card bank',
  '  %%@step ask "The shop asks"',
  '  shop->>bank: Charge',
  '  %%@state bank waiting "For approval"',
  '  %%@step reply "The bank replies"',
  '  bank-->>shop: Approved',
]
const nested = [
  'flowchart LR',
  '  web[Website] --> pay',
  '  mermaid pay["Payments"] {',
  ...steps.map((line) => '  ' + line),
  '  }',
  '  %%@relay 1',
  '  %%@view store "Store"',
].join('\n')

for (const [place, source, enter] of [
  ['with commands between its messages', steps.join('\n')],
  ['written inside a part', nested, 'Explore Payments'],
]) {
  test('choosing a step moves the cursor to its line in a sequence ' + place, async (t) => {
    const { page, put, cursorReaches } = await playground(t)
    await put(source)
    if (enter) await page.getByRole('button', { name: enter, exact: true }).click()
    await page.locator('.pg-article').getByRole('button', { name: 'Reply', exact: true }).click()
    await cursorReaches('%%@step reply "The bank replies"')
  })

  test('choosing a participant moves the cursor to its line in a sequence ' + place, async (t) => {
    const { page, put, cursorReaches } = await playground(t)
    await put(source)
    if (enter) await page.getByRole('button', { name: enter, exact: true }).click()
    await page.locator('.pg-article svg:visible [data-node=bank]').first().click()
    await cursorReaches('participant bank as Card bank')
  })
}

for (const [key, enter, message] of [
  ['sequence', 'Explore Payments', 'Checkout → Payments: Pay for order'],
  ['inside', 'Explore Orders', 'Website → Orders: Place order'],
])
  test('the ' + key + ' example draws cleanly, opens and plays its messages', async (t) => {
    const { page, get, wait } = await playground(t)
    await page.selectOption('#examples', key)
    await wait()
    assert.equal(await get('issues').isVisible(), false)
    await page.getByRole('button', { name: enter, exact: true }).click()
    const figure = page.locator('.pg-article figure:visible')
    await figure.getByText(message, { exact: true }).waitFor({ state: 'attached' })
    await plays(page)
  })

test('the colors example draws cleanly and its legend explains both colors', async (t) => {
  const { page, get, wait } = await playground(t)
  await page.selectOption('#examples', 'colors')
  await wait()
  assert.equal(await get('issues').isVisible(), false)
  const drawing = page.locator('.pg-article svg:visible').first()
  await drawing.getByText('Down right now', { exact: true }).waitFor()
  await drawing.getByText('Slower than usual', { exact: true }).waitFor()
})

/** Every view of a document's only system, as pictures. */
async function drawings(markdown) {
  const { roots, report } = value(await prepareDocument(markdown))
  assert.deepEqual(report.diagnostics, [])
  return roots[0].views.map(({ scene }) => [scene.path, value(renderSvg(scene, { theme: 'light' }))])
}

test('Copy system from an open sequence gives a document with the same drawings', async (t) => {
  const { page, get, wait, copied } = await playground(t)
  await page.selectOption('#examples', 'inside')
  await wait()
  await page.getByRole('button', { name: 'Explore Orders', exact: true }).click()
  const copy = await drawings(await copied(get('copy')))
  assert.deepEqual(copy.map(([path]) => path), ['shop', 'shop.orders'])
  assert.deepEqual(copy, await drawings(inside))
})

test('a pasted sequence downloads as a fence that draws on its own', async (t) => {
  const { page, get, put } = await playground(t)
  await put(pay)
  const [file] = await Promise.all([page.waitForEvent('download'), get('save').click()])
  assert.equal(await readFile(await file.path(), 'utf8'), '```mermaid\n' + pay + '\n%%@relay 1\n```')
})

/** Changes one message in the open editor, which must hold the inner diagram and nothing around it. */
async function editMessage(page) {
  const editor = page.getByLabel('Diagram source')
  await editor.waitFor()
  const body = await editor.inputValue()
  assert.match(body, /^\s*sequenceDiagram\n/)
  assert.doesNotMatch(body, /flowchart|mermaid|%%@view/)
  await editor.fill(body.replace('Charge card', 'Take payment'))
  await page.locator('.pg-foot [data-state=ready]').waitFor({ state: 'attached' })
  await page.getByRole('button', { name: 'Apply', exact: true }).click()
}

test('Playground edits a sequence inside a part without offering the fence around it', async (t) => {
  const { page, get, wait } = await playground(t)
  await page.selectOption('#examples', 'inside')
  await wait()
  await page.getByRole('button', { name: 'Explore Orders', exact: true }).click()
  await get('edit').click()
  await wait()
  await editMessage(page)
  await wait()
  assert.equal(await get('input').inputValue(), inside.replace('Charge card', 'Take payment'))
})

test('Read edits a sequence inside a part without offering the fence around it', async (t) => {
  const page = await open(t, '#read')
  await page.locator('#article .read-source').first().waitFor()
  await page
    .locator('#file')
    .setInputFiles({ name: 'orders.md', mimeType: 'text/markdown', buffer: Buffer.from(inside) })
  await page.getByText('orders.md', { exact: true }).waitFor()
  await page.locator('#article').getByRole('button', { name: 'Explore Orders', exact: true }).click()
  await page.locator('#article .read-source button').click()
  await editMessage(page)
  await page.getByText('orders.md · Edited', { exact: true }).waitFor()
  const [file] = await Promise.all([
    page.waitForEvent('download'),
    page.getByRole('button', { name: 'Download revised Markdown' }).click(),
  ])
  assert.equal(await readFile(await file.path(), 'utf8'), inside.replace('Charge card', 'Take payment'))
})

test('a named color picked in the Colors panel copies as options that color a part', async (t) => {
  const { page, get, wait, copied } = await playground(t)
  await page.getByRole('button', { name: 'Colors', exact: true }).click()
  const red = get('panel').getByRole('textbox', { name: /^red$/i })
  await red.fill('#ffb0a0', { timeout: 3000 })
  await wait()
  const text = await copied(page.getByRole('button', { name: 'Copy as options', exact: true }))
  assert.match(text, /^colors: /)
  const colors = JSON.parse(text.slice('colors: '.length))
  // The other mode keeps Relay's own red.
  assert.deepEqual(colors, { swatches: { red: { light: '#ffb0a0', dark: '#f4a6a0' } } })
  const markdown = '```mermaid\nflowchart LR\na[Shop]:::red --> b[Bank]\n%%@relay 1\n%%@legend red "Down"\n```'
  const { roots } = value(await prepareDocument(markdown, { colors }))
  assert.match(value(renderSvg(roots[0].views[0].scene, { theme: 'light' })), /fill="#ffb0a0"/)
})

/** Starts the packed extension on one document. The panel's page is a real one, under its own CSP. */
function editor(t, markdown, cursor = 0) {
  const document = {
    uri: 'file:///pay.md', fileName: 'pay.md', version: 1, isClosed: false, languageId: 'markdown',
    getText: () => markdown, offsetAt: (position) => position, positionAt: (offset) => offset,
  }
  const host = { document, dialogs: [], commands: new Map() }
  const noop = () => ({ dispose() {} })
  const origin = 'http://relay-panel.invalid'
  let receive, page
  const rendered = Promise.withResolvers()
  const webview = {
    cspSource: origin,
    html: '',
    asWebviewUri: (path) => origin + '/' + path,
    onDidReceiveMessage: (listener) => ((receive = listener), noop()),
    async postMessage(message) {
      if (page) await page.evaluate((data) => window.postMessage(data, '*'), message)
      if (message.op === 'render') rendered.resolve(message)
      return true
    },
  }
  let closed
  const panel = { active: false, webview, reveal() {}, dispose: () => closed(), onDidDispose: (cb) => ((closed = cb), noop()) }
  /** Starts the preview without a page and gives what the panel would be asked to draw. */
  host.preview = async () => {
    await host.commands.get('relay.openSidePreview')()
    await receive({ op: 'ready' })
    return rendered.promise
  }
  /** Starts the preview in a browser page, the way VS Code shows it. */
  host.previewPage = async () => {
    await host.commands.get('relay.openSidePreview')()
    page = await browser.newPage({ viewport: { width: 1100, height: 900 } })
    page.setDefaultTimeout(7500)
    t.after(() => page.close())
    await page.exposeFunction('relayPost', (message) => receive(message))
    await page.addInitScript(() => {
      window.acquireVsCodeApi = () => ({ postMessage: (message) => void window.relayPost(message) })
    })
    await page.route(origin + '/**', async (route) => {
      const { pathname } = new URL(route.request().url())
      if (pathname === '/') return route.fulfill({ contentType: 'text/html', body: webview.html })
      return route.fulfill({ path: join(dir, pathname) })
    })
    await page.goto(origin + '/')
    return page
  }
  globalThis.relayEditorTest = {
    ColorThemeKind: { Light: 1, HighContrastLight: 4 },
    ViewColumn: { Beside: -2 },
    Uri: { joinPath: (...parts) => parts.join('/') },
    Range: function (start, end) {
      return { start, end }
    },
    CodeActionKind: { QuickFix: 'quickfix' },
    DiagnosticSeverity: { Error: 0, Warning: 1 },
    Diagnostic: class {
      constructor(range, message, severity) {
        Object.assign(this, { range, message, severity })
      }
    },
    WorkspaceEdit: class {
      edits = []
      replace(uri, { start, end }, text) {
        this.edits.push({ start, end, text })
      }
    },
    window: {
      activeTextEditor: { document, selection: { active: cursor } },
      activeColorTheme: { kind: 1 },
      createWebviewPanel: () => panel,
      onDidChangeActiveColorTheme: noop,
      onDidChangeActiveTextEditor: noop,
      showInformationMessage: async (message) => void host.dialogs.push(message),
      showWarningMessage: async (message) => void host.dialogs.push(message),
      showErrorMessage: async (message) => assert.fail(message),
    },
    workspace: {
      getConfiguration: () => ({ get: (key) => ({ columnWidth: 1088 })[key] }),
      onDidChangeConfiguration: noop,
      onDidChangeTextDocument: noop,
      onDidOpenTextDocument: noop,
      onDidCloseTextDocument: noop,
    },
    languages: {
      createDiagnosticCollection: () => ({ ...noop(), set() {}, clear() {} }),
      registerCodeActionsProvider: noop,
      registerRenameProvider: (_, provider) => ((host.rename = provider), noop()),
    },
    commands: { registerCommand: (name, run) => (host.commands.set(name, run), noop()) },
  }
  const context = { extensionPath, extensionUri: 'extension', subscriptions: [] }
  t.after(() => {
    for (const item of context.subscriptions.reverse()) item.dispose()
  })
  // A fresh copy of the bundle reads this test's stand-in.
  const require = createRequire(import.meta.url)
  const main = join(extensionPath, manifest.main)
  for (const path of [join(dir, 'node_modules/vscode/index.js'), main]) delete require.cache[realpathSync(path)]
  require(main).activate(context)
  return host
}

test('the VS Code preview opens a sequence and plays it', { timeout: 30000 }, async (t) => {
  const page = await editor(t, checkout).previewPage()
  await page.locator('main figure').first().waitFor()
  await page.getByRole('button', { name: 'Explore Payments', exact: true }).click()
  await page.getByText('shop.payments · poster', { exact: true }).waitFor()
  await plays(page)
})

test('VS Code renames a participant in its sequence and in the flowchart that shows it', { timeout: 20000 }, async (t) => {
  const host = editor(t, checkout)
  const { edits } = await host.rename.provideRenameEdits(
    host.document, checkout.indexOf('bank-->>'), 'acquirer',
  )
  const renamed = edits
    .toSorted((a, b) => b.start - a.start)
    .reduce((text, { start, end, text: next }) => text.slice(0, start) + next + text.slice(end), checkout)
  const expected = checkout
    .replace('bank[Card provider]', 'acquirer[Card provider]')
    .replace('participant bank as', 'participant acquirer as')
    .replace('payments->>bank:', 'payments->>acquirer:')
    .replaceAll('bank-->>payments:', 'acquirer-->>payments:')
  assert.equal(renamed, expected)
})

test('VS Code exports a sequence under its path', { timeout: 20000 }, async (t) => {
  const host = editor(t, checkout, checkout.indexOf('Charge $42'))
  await host.commands.get('relay.exportSvg')()
  assert.deepEqual(host.dialogs, ['Export shop.payments · poster · light · wide?'])
})

test('VS Code exports the diagram inside a part when the cursor is in it', { timeout: 20000 }, async (t) => {
  const host = editor(t, inside, inside.indexOf('Charge card'))
  await host.commands.get('relay.exportSvg')()
  assert.deepEqual(host.dialogs, ['Export shop.orders · poster · light · wide?'])
})

test('VS Code finds a participant written inside a part', { timeout: 20000 }, async (t) => {
  const host = editor(t, inside)
  const start = inside.indexOf('stripe-->>orders')
  assert.deepEqual(await host.rename.prepareRename(host.document, start + 2), {
    range: { start, end: start + 6 },
    placeholder: 'stripe',
  })
})

test('the VS Code preview says Relay doesn’t draw a pie chart yet', { timeout: 20000 }, async (t) => {
  const { html, findings } = await editor(t, '```mermaid\npie title Pets\n  "Dogs" : 386\n```\n').preview()
  assert.match(html, /Dogs/)
  assert.match([...findings.map(({ message, repair }) => message + ' ' + repair), html].join('\n'), notDrawn)
})
