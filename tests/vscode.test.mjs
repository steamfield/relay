import test from 'node:test'
import assert from 'node:assert/strict'
import { mkdtempSync, mkdirSync, readFileSync, writeFileSync, rmSync } from 'node:fs'
import { execFileSync } from 'node:child_process'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { createRequire } from 'node:module'
import { renderMarkdown } from 'relay-diagrams/reader'
import { renderSvg } from 'relay-diagrams/render'
import { validateDocument } from 'relay-diagrams/validate'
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

// Execute the real packed extension against only a narrow VS Code API fixture. No user editor or file is opened.
test(
  'packaged commands export the selected view and the cursor poster, and reject edits during Save',
  { timeout: 20000 },
  async (t) => {
    const dir = mkdtempSync(join(tmpdir(), 'relay-vsix-check-'))
    const archive = join(dir, 'host.vsix')
    const context = { extensionPath: join(dir, 'extension'), extensionUri: 'extension', subscriptions: [] }
    t.after(() => {
      for (const item of context.subscriptions.reverse()) item.dispose()
      delete globalThis.relayEditorTest
      rmSync(dir, { recursive: true, force: true })
    })
    execFileSync(process.execPath, ['apps/vscode/build.mjs', archive])
    execFileSync('unzip', ['-q', archive, '-d', dir])
    const manifest = JSON.parse(readFileSync(join(context.extensionPath, 'package.json')))
    assert.equal(manifest.contributes['markdown.markdownItPlugins'], undefined)
    const document = {
      uri: 'file:///shop.md',
      fileName: 'shop.md',
      version: 1,
      isClosed: false,
      languageId: 'markdown',
      getText: () => shop,
      offsetAt: () => shop.indexOf('orders[Orders]'),
    }
    const editor = { document, selection: { active: 0 } }
    const commands = new Map()
    const outputs = [],
      warnings = [],
      dialogs = []
    let receive,
      closed,
      change,
      whileSaving = () => {}
    const ready = Promise.withResolvers()
    const noop = () => ({ dispose() {} })
    const panel = {
      active: false,
      webview: {
        asWebviewUri: (s) => s,
        cspSource: 'https://local.invalid',
        onDidReceiveMessage(cb) {
          receive = cb
          return noop()
        },
        async postMessage(message) {
          if (message.op === 'render') ready.resolve(message)
          return true
        },
      },
      onDidDispose(cb) {
        closed = cb
        return noop()
      },
      dispose() {
        closed()
      },
    }
    globalThis.relayEditorTest = {
      ColorThemeKind: { Light: 1, HighContrastLight: 4 },
      ViewColumn: { Beside: -2 },
      Uri: { joinPath: join },
      window: {
        activeTextEditor: editor,
        activeColorTheme: { kind: 1 },
        createWebviewPanel: () => panel,
        onDidChangeActiveColorTheme: noop,
        onDidChangeActiveTextEditor: noop,
        showInformationMessage: async (message) => {
          dialogs.push(message)
          return 'Choose destination'
        },
        showSaveDialog: async () => {
          whileSaving()
          return { scheme: 'file', path: 'chosen.svg' }
        },
        showWarningMessage: async (message) => warnings.push(message),
        showErrorMessage: async (message) => assert.fail(message),
      },
      workspace: {
        onDidChangeTextDocument(cb) {
          change = cb
          return noop()
        },
        onDidCloseTextDocument: noop,
        fs: { writeFile: async (uri, data) => outputs.push([uri.path, data.toString()]) },
      },
      languages: {
        createDiagnosticCollection: () => ({ ...noop(), set() {}, clear() {} }),
        registerCodeActionsProvider: noop,
      },
      commands: {
        registerCommand(name, cb) {
          commands.set(name, cb)
          return noop()
        },
      },
    }
    mkdirSync(join(dir, 'node_modules/vscode'), { recursive: true })
    writeFileSync(join(dir, 'node_modules/vscode/index.js'), 'module.exports=globalThis.relayEditorTest')
    const extension = createRequire(import.meta.url)(join(context.extensionPath, manifest.main))
    extension.activate(context)
    await commands.get('relay.openSidePreview')()
    await receive({ op: 'ready' })
    const rendered = await ready.promise
    assert.match(rendered.html, /Retry worker/)
    assert.match(panel.webview.html, /default-src 'none'/)
    const exportCommand = commands.get('relay.exportSvg')
    await receive({ ...retry, op: 'select', ticket: rendered.ticket })
    panel.active = true
    await exportCommand()
    panel.active = false
    await exportCommand()
    whileSaving = () => {
      document.version++
      change({ document, contentChanges: [{}] })
    }
    await exportCommand()
    await receive({ ...retry, ticket: rendered.ticket })
    assert.deepEqual(outputs, [
      ['chosen.svg', renderSvg(article.roots[0].views[2].scene, { theme: 'light', step: 'attempt' }).value],
      ['chosen.svg', renderSvg(article.roots[0].views[0].scene, { theme: 'light' }).value],
    ])
    assert.deepEqual(dialogs, [
      'Export shop.payments.retry · attempt · light · wide?',
      'Export shop · poster · light · wide?',
      'Export shop · poster · light · wide?',
    ])
    assert.deepEqual(warnings, ['The diagram changed. Select the current diagram and export again.'])
  },
)
