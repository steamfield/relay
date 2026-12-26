/** Runs the packaged extension against a small VS Code stand-in. */
import { before, after } from 'node:test'
import { Worker } from 'node:worker_threads'
import { EventEmitter, once } from 'node:events'
import assert from 'node:assert/strict'
import { mkdtempSync, mkdirSync, readFileSync, realpathSync, writeFileSync, rmSync } from 'node:fs'
import { execFileSync } from 'node:child_process'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { createRequire } from 'node:module'

/** Installs the packed extension once. Each test then starts it against a narrow stand-in for VS Code. */
export let dir, extensionPath, manifest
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
export function launch(t, { markdown, others = [], cursor = 0, columnWidth = 1088, colors }) {
  const open = (text, name = 'shop.md', scheme = 'file', languageId = 'markdown') => ({
    text,
    uri: { scheme, toString: () => scheme + ':///' + name },
    fileName: name,
    version: 1,
    isClosed: false,
    languageId,
    getText() {
      return this.text
    },
    offsetAt: (position) => position,
    positionAt: (offset) => offset,
  })
  let document = open(markdown)
  const textDocuments = [...others.map((args) => open(...args)), document]
  const diagnostics = new Map()
  // The version of each document that its listed problems are about.
  const answered = new Map()
  const updates = new EventEmitter()
  const requests = []
  const send = Worker.prototype.postMessage
  t.mock.method(Worker.prototype, 'postMessage', function (job, ...args) {
    requests.push(job)
    return send.call(this, job, ...args)
  })
  const editor = {
    commands: new Map(),
    panels: {},
    dialogs: [],
    warnings: [],
    outputs: [],
    requests,
    diagnostics,
    history: [],
    get problems() {
      return diagnostics.get(document.uri.toString()) ?? []
    },
    /** Waits for the problems of the text as it is now. */
    async checked(doc = document) {
      const uri = doc.uri.toString()
      while (!diagnostics.has(uri) || answered.get(uri) !== doc.version) await once(updates, 'checked')
      return diagnostics.get(uri)
    },
    open(...args) {
      const doc = open(...args)
      textDocuments.push(doc)
      listeners.open.forEach((cb) => cb(doc))
      return doc
    },
    focus(doc) {
      const next = { document: doc }
      globalThis.relayEditorTest.window.activeTextEditor = next
      listeners.active.forEach((cb) => cb(next))
    },
    close(doc) {
      doc.isClosed = true
      textDocuments.splice(textDocuments.indexOf(doc), 1)
      listeners.close.forEach((cb) => cb(doc))
    },
    whileSaving() {},
    get document() { return document },
    /** Replaces the text as typing would. */
    edit(next, document = editor.document) {
      document.text = next
      document.version++
      listeners.change.forEach((cb) => cb({ document, contentChanges: [{}] }))
    },
    /** Closes the file and opens it again with what is on disk by then, which gives it a new document. */
    reopen(saved) {
      editor.close(document)
      document = editor.open(saved)
    },
    setColors(next) {
      colors = next
      listeners.settings.forEach((cb) => cb({ affectsConfiguration: (name) => name === 'relay.colors' }))
    },
    setColumnWidth(width) {
      columnWidth = width
      answered.clear()
      listeners.settings.forEach((cb) => cb({ affectsConfiguration: (name) => name === 'relay.columnWidth' }))
    },
  }
  const listeners = { change: [], close: [], active: [], open: [], settings: [] }
  const noop = () => ({ dispose() {} })
  const listen = (list) => (cb) => (list.push(cb), { dispose() {} })
  globalThis.relayEditorTest = {
    ColorThemeKind: { Light: 1, HighContrastLight: 4 },
    ViewColumn: { Beside: -2 },
    Uri: { joinPath: join },
    Range: function (start, end) {
      return { start, end }
    },
    CodeActionKind: { QuickFix: 'quickfix' },
    CodeAction: class {
      constructor(title, kind) {
        Object.assign(this, { title, kind })
      }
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
      activeTextEditor: {
        document,
        selection: { active: cursor },
        async edit(change) {
          change({
            replace({ start, end }, value) {
              editor.edit(document.text.slice(0, start) + value + document.text.slice(end))
            },
          })
          return true
        },
      },
      activeColorTheme: { kind: 1 },
      createWebviewPanel: (type) => (editor.panels[type] = fakePanel()),
      onDidChangeActiveColorTheme: noop,
      onDidChangeActiveTextEditor: listen(listeners.active),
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
      textDocuments,
      getConfiguration: () => ({ get: (key) => ({ columnWidth, colors })[key] }),
      onDidChangeConfiguration: listen(listeners.settings),
      onDidChangeTextDocument: listen(listeners.change),
      onDidOpenTextDocument: listen(listeners.open),
      onDidCloseTextDocument: listen(listeners.close),
      fs: { writeFile: async (uri, data) => editor.outputs.push([uri.path, data.toString()]) },
    },
    languages: {
      createDiagnosticCollection: () => ({
        set(uri, problems) {
          diagnostics.set(uri.toString(), problems)
          answered.set(uri.toString(), textDocuments.find((doc) => doc.uri === uri).version)
          editor.history.push([uri.toString(), problems])
          updates.emit('checked')
        },
        delete: (uri) => diagnostics.delete(uri.toString()),
        clear: () => diagnostics.clear(),
        dispose: () => diagnostics.clear(),
      }),
      registerCompletionItemProvider: noop,
      registerHoverProvider: noop,
      registerCodeActionsProvider: (_, provider) => ((editor.fixes = provider), noop()),
      registerRenameProvider: (_, provider) => ((editor.rename = provider), noop()),
    },
    commands: {
      registerCommand: (name, cb) => (editor.commands.set(name, cb), noop()),
    },
  }
  const context = { extensionPath, extensionUri: 'extension', subscriptions: [] }
  editor.context = context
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
