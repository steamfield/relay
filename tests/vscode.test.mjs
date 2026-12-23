import test, { after, before } from 'node:test'
import assert from 'node:assert/strict'
import { mkdtempSync, mkdirSync, readFileSync, realpathSync, writeFileSync, rmSync } from 'node:fs'
import { execFileSync } from 'node:child_process'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { createRequire } from 'node:module'
import { renamePart } from 'relay-diagrams/author'
import { compileDocument } from 'relay-diagrams/markdown'
import { renderMarkdown } from 'relay-diagrams/reader'
import { renderSvg } from 'relay-diagrams/render'
import { validateDocument } from 'relay-diagrams/validate'
import { value } from './fixtures.mjs'
import { panelTarget, cursorTarget, revised } from '../apps/vscode/src/protocol.mjs'

const shop = readFileSync('Examples/shop.md', 'utf8')
const mixed = readFileSync('Examples/relay-walkthrough.md', 'utf8')
const article = (await renderMarkdown(shop)).value
const ticket = { uri: 'file:///shop.md', version: 3, panel: 'abc', generation: 2 }
const result = { ticket, views: article.roots.map((root) => root.views), findings: [] }
const retry = { op: 'export', root: 0, path: 'shop.payments.retry', step: 'attempt', ticket }

test('editor and panel select separate diagrams without crossing the selected fence', () => {
  const root = cursorTarget(result, shop.indexOf('orders[Orders]'))
  const button = panelTarget(result, retry)
  assert.deepEqual(root, article.roots[0].views[0])
  assert.deepEqual(button, { op: 'export', step: 'attempt', view: article.roots[0].views[2] })
  assert.equal(cursorTarget(result, root.range.end), undefined)
  assert.equal(cursorTarget(result, 0), undefined)
})

test('wrong document, stale generation, closed panel and unknown targets give no panel action', () => {
  for (const patch of [{ uri: 'file:///copy.md' }, { version: 2 }, { panel: 'closed' }, { generation: 1 }]) {
    assert.equal(
      panelTarget(result, { ...retry, ticket: { ...ticket, ...patch } }),
      undefined,
      JSON.stringify(patch),
    )
  }
  for (const patch of [
    { op: 'writeFile' },
    { op: 'command' },
    { path: 'shop.payments' },
    { step: 'unknown' },
    { step: 42 },
    { root: '0' },
    { root: -1 },
    { root: 3 },
    { path: 'shop.secret' },
    { op: 'problem', index: 5 },
  ]) {
    assert.equal(panelTarget(result, { ...retry, ...patch }), undefined, JSON.stringify(patch))
  }
  for (const input of [null, {}, undefined, 0, '', []]) assert.equal(panelTarget(result, input), undefined)
})

test('source reveal and token repair stay inside the validated original UTF-16 range', () => {
  const markdown = '🍏\r\n\r\n' + mixed.replaceAll('\n', '\r\n')
  const broken = markdown.replace(' -> provider "Busy"', ' -> provder "Busy"')
  const findings = validateDocument(broken).value.diagnostics
  const action = panelTarget({ ...result, findings }, { op: 'problem', ticket, index: 0 })
  assert.deepEqual(action, { op: 'reveal', range: findings[0].range })
  assert.equal(broken.slice(action.range.start, action.range.end), 'provder')
  assert.equal(revised(broken, findings[0], 'provider'), markdown)
  assert.equal(revised(markdown, findings[0], 'provider'), undefined)
  assert.equal(revised(broken, findings[0], 'provider\n```'), undefined)
})

/** Installs the packed extension once. Each test then starts it against a narrow stand-in for VS Code. */
let dir, extensionPath, manifest
before(() => {
  dir = mkdtempSync(join(tmpdir(), 'relay-vsix-check-'))
  extensionPath = join(dir, 'extension')
  const archive = join(dir, 'host.vsix')
  execFileSync(process.execPath, ['apps/vscode/build.mjs', archive])
  execFileSync('unzip', ['-q', archive, '-d', dir])
  manifest = JSON.parse(readFileSync(join(extensionPath, 'package.json')))
  mkdirSync(join(dir, 'node_modules/vscode'), { recursive: true })
  writeFileSync(join(dir, 'node_modules/vscode/index.js'), 'module.exports=globalThis.relayEditorTest')
})
after(() => {
  delete globalThis.relayEditorTest
  rmSync(dir, { recursive: true, force: true })
})

/** A panel that records what it is sent, and lets a test wait for a page or a message. */
function fakePanel() {
  const waiting = new Set()
  const listeners = {}
  const seen = (item) => waiting.forEach((check) => check(item))
  let html = ''
  const until = (matches) =>
    new Promise((resolve) => {
      const check = (item) => {
        if (!matches(item)) return
        waiting.delete(check)
        resolve(item)
      }
      waiting.add(check)
    })
  return {
    active: false,
    until,
    receive: (message) => listeners.message(message),
    reveal() {},
    dispose: () => listeners.dispose(),
    onDidDispose: (cb) => ((listeners.dispose = cb), { dispose() {} }),
    webview: {
      cspSource: 'https://local.invalid',
      asWebviewUri: (s) => s,
      onDidReceiveMessage: (cb) => ((listeners.message = cb), { dispose() {} }),
      async postMessage(message) {
        seen(message)
        return true
      },
      get html() {
        return html
      },
      set html(value) {
        html = value
        seen(value)
      },
    },
  }
}

/** Starts the extension with one Markdown document open, and returns what a person can do and see. */
function launch(t, { markdown, cursor = 0, columnWidth = 1088 }) {
  const open = (text) => ({
    text,
    uri: 'file:///shop.md',
    fileName: 'shop.md',
    version: 1,
    isClosed: false,
    languageId: 'markdown',
    getText() {
      return this.text
    },
    offsetAt: (position) => position,
    positionAt: (offset) => offset,
  })
  let document = open(markdown)
  const editor = {
    commands: new Map(),
    panels: {},
    dialogs: [],
    warnings: [],
    outputs: [],
    problems: [],
    whileSaving() {},
    document,
    /** Replaces the text as typing would. */
    edit(next) {
      document.text = next
      document.version++
      listeners.change.forEach((cb) => cb({ document, contentChanges: [{}] }))
    },
    /** Closes the file and opens it again with what is on disk by then, which gives it a new document. */
    reopen(saved) {
      document.isClosed = true
      document = open(saved)
      listeners.open.forEach((cb) => cb(document))
    },
    setColumnWidth(width) {
      columnWidth = width
      listeners.settings.forEach((cb) => cb({ affectsConfiguration: (name) => name === 'relay.columnWidth' }))
    },
  }
  const listeners = { change: [], open: [], settings: [] }
  const noop = () => ({ dispose() {} })
  const listen = (list) => (cb) => (list.push(cb), { dispose() {} })
  globalThis.relayEditorTest = {
    ColorThemeKind: { Light: 1, HighContrastLight: 4 },
    ViewColumn: { Beside: -2 },
    Uri: { joinPath: join },
    Range: function (start, end) {
      return { start, end }
    },
    DiagnosticSeverity: { Error: 0, Warning: 1 },
    Diagnostic: class {
      constructor(range, message, severity) {
        Object.assign(this, { range, message, severity })
      }
    },
    WorkspaceEdit: class {
      edits = []
      replace(uri, range, replacement) {
        this.edits.push([uri, range.start, range.end, replacement])
      }
    },
    window: {
      activeTextEditor: { document, selection: { active: cursor } },
      activeColorTheme: { kind: 1 },
      createWebviewPanel: (type) => (editor.panels[type] = fakePanel()),
      onDidChangeActiveColorTheme: noop,
      onDidChangeActiveTextEditor: noop,
      showInformationMessage: async (message) => {
        editor.dialogs.push(message)
        return 'Choose destination'
      },
      showSaveDialog: async () => {
        editor.whileSaving()
        return { scheme: 'file', path: 'chosen.svg' }
      },
      showWarningMessage: async (message) => editor.warnings.push(message),
      showErrorMessage: async (message) => assert.fail(message),
    },
    workspace: {
      getConfiguration: () => ({ get: () => columnWidth }),
      onDidChangeConfiguration: listen(listeners.settings),
      onDidChangeTextDocument: listen(listeners.change),
      onDidOpenTextDocument: listen(listeners.open),
      onDidCloseTextDocument: noop,
      fs: { writeFile: async (uri, data) => editor.outputs.push([uri.path, data.toString()]) },
    },
    languages: {
      createDiagnosticCollection: () => ({
        ...noop(),
        set: (_, problems) => (editor.problems = problems),
        clear: () => (editor.problems = []),
      }),
      registerCodeActionsProvider: noop,
      registerRenameProvider: (_, provider) => ((editor.rename = provider), noop()),
    },
    commands: {
      registerCommand: (name, cb) => (editor.commands.set(name, cb), noop()),
    },
  }
  const context = { extensionPath, extensionUri: 'extension', subscriptions: [] }
  t.after(() => {
    for (const item of context.subscriptions.reverse()) item.dispose()
  })
  // A fresh copy of the bundle reads this test's stand-in.
  const require = createRequire(import.meta.url)
  for (const path of [join(dir, 'node_modules/vscode/index.js'), join(extensionPath, manifest.main)])
    delete require.cache[realpathSync(path)]
  require(join(extensionPath, manifest.main)).activate(context)
  return editor
}

test(
  'packaged commands export the selected view and the cursor poster, and reject edits during Save',
  { timeout: 20000 },
  async (t) => {
    assert.equal(manifest.contributes['markdown.markdownItPlugins'], undefined)
    const editor = launch(t, { markdown: shop, cursor: shop.indexOf('orders[Orders]') })
    await editor.commands.get('relay.openSidePreview')()
    const panel = editor.panels['relay.preview']
    const drawn = panel.until((message) => message.op === 'render')
    await panel.receive({ op: 'ready' })
    const rendered = await drawn
    assert.match(rendered.html, /Retry worker/)
    assert.match(panel.webview.html, /default-src 'none'/)
    const exportCommand = editor.commands.get('relay.exportSvg')
    await panel.receive({ ...retry, op: 'select', ticket: rendered.ticket })
    panel.active = true
    await exportCommand()
    panel.active = false
    await exportCommand()
    editor.whileSaving = () => editor.edit(shop)
    await exportCommand()
    await panel.receive({ ...retry, ticket: rendered.ticket })
    assert.deepEqual(editor.outputs, [
      ['chosen.svg', renderSvg(article.roots[0].views[2].scene, { theme: 'light', step: 'attempt' }).value],
      ['chosen.svg', renderSvg(article.roots[0].views[0].scene, { theme: 'light' }).value],
    ])
    assert.deepEqual(editor.dialogs, [
      'Export shop.payments.retry · attempt · light · wide?',
      'Export shop · poster · light · wide?',
      'Export shop · poster · light · wide?',
    ])
    assert.deepEqual(editor.warnings, ['The diagram changed. Select the current diagram and export again.'])
  },
)

test(
  'Show All Views draws every view, then follows edits and the column width',
  { timeout: 20000 },
  async (t) => {
    const editor = launch(t, { markdown: shop })
    await editor.commands.get('relay.showAllViews')()
    const panel = editor.panels['relay.allViews']
    const shows = (pattern) => panel.until((page) => pattern.test(page))

    const page = await shows(/<h1>4 diagrams, /)
    assert.match(page, /checked for a 1088 px column/)
    assert.match(page, /default-src 'none'; img-src data:/)
    const titles = [...page.matchAll(/<h[23]>(.*?)<\/h/g)].map(([, title]) => title)
    assert.deepEqual(
      titles,
      article.roots[0].views.map((view) => view.scene.title),
    )

    const narrow = shows(/checked for a 640 px column/)
    editor.setColumnWidth(640)
    await narrow

    const empty = shows(/There are no diagrams to show/)
    editor.edit('Only prose.')
    await empty
  },
)

test(
  'Show All Views says what is wrong, whether other diagrams are drawn or none is',
  { timeout: 20000 },
  async (t) => {
    const good = '```mermaid\nflowchart LR\n  app --> db\n  %%@relay 1\n```\n'
    const broken = good.replace('%%@relay 1', '%%@relay 1\n  %%@kind ghost store')
    const editor = launch(t, { markdown: good + '\n' + broken })
    await editor.commands.get('relay.showAllViews')()
    const panel = editor.panels['relay.allViews']
    const shows = (pattern) => panel.until((page) => pattern.test(page))

    assert.match(await shows(/<h1>1 diagram, /), /<li>Line 11: [^<]*ghost/)

    const alone = shows(/<li>Line 5: [^<]*ghost/)
    editor.edit(broken)
    assert.doesNotMatch(await alone, /There are no diagrams/)
  },
)

test('Show All Views follows its file through a close and reopen', { timeout: 20000 }, async (t) => {
  const editor = launch(t, { markdown: shop })
  await editor.commands.get('relay.showAllViews')()
  const panel = editor.panels['relay.allViews']
  const shows = (pattern) => panel.until((page) => pattern.test(page))
  await shows(/<h1>4 diagrams, /)

  const reopened = shows(/<h1>1 diagram, /)
  editor.reopen('```mermaid\nflowchart LR\n  app --> db\n  %%@relay 1\n```\n')
  await reopened

  const edited = shows(/There are no diagrams to show/)
  editor.edit('Only prose.')
  await edited
})

test(
  'the column width decides which drawings Problems warns about, and a width out of range uses the nearest limit',
  { timeout: 20000 },
  async (t) => {
    const chain =
      '```mermaid\nflowchart LR\n  app --> api --> queue --> worker --> store\n  %%@relay 1\n```\n'
    const editor = launch(t, { markdown: chain, columnWidth: 4000 })
    await editor.commands.get('relay.openSidePreview')()
    const panel = editor.panels['relay.preview']
    const drawn = () => panel.until((message) => message.op === 'render')
    const wide = drawn()
    await panel.receive({ op: 'ready' })
    await wide
    assert.deepEqual(editor.problems, [])

    const narrow = drawn()
    editor.setColumnWidth(100)
    await narrow
    assert.deepEqual(
      editor.problems.map(({ code, severity }) => [code, severity]),
      [['W_FOLD', 1]],
    )
    assert.match(editor.problems[0].message, /480/)
  },
)

const system = readFileSync('docs/large-systems.md', 'utf8')
const positionOf = (text) => system.indexOf(text)

test(
  'Rename Symbol edits every mention in the unsaved text, or says why it will not',
  { timeout: 20000 },
  async (t) => {
    const editor = launch(t, { markdown: system })
    const { document, rename } = editor
    const inner = positionOf('refunds --> stripe') + 'refunds --> '.length

    assert.deepEqual(await rename.prepareRename(document, inner + 2), {
      range: { start: inner, end: inner + 'stripe'.length },
      placeholder: 'stripe',
    })
    const { edits } = await rename.provideRenameEdits(document, inner, 'payments')
    const expected = value(
      renamePart(value(compileDocument(system)), { root: 0, view: 'shop', id: 'stripe' }, 'payments'),
    ).edits
    assert.ok(expected.length > 4)
    assert.deepEqual(
      edits,
      expected.map(({ range, text }) => [document.uri, range.start, range.end, text]),
    )

    await assert.rejects(rename.provideRenameEdits(document, inner, 'mailer'), /already means another part/)
    await assert.rejects(
      rename.prepareRename(document, positionOf('Background work]')),
      /Put the cursor on the ID/,
    )
    assert.equal(await rename.prepareRename(document, positionOf('One drawing can hold')), undefined)
  },
)

test('a rename is dropped when the text changes while it runs', { timeout: 20000 }, async (t) => {
  const editor = launch(t, { markdown: system })
  const renaming = editor.rename.provideRenameEdits(editor.document, positionOf('stripe[Stripe]'), 'payments')
  editor.edit('A new first line.\n' + system)
  await assert.rejects(renaming, /The document changed/)
})
