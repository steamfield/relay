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
  const messages = []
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
    messages,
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
        messages.push(message)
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

class Uri {
  static joinPath = join
  constructor(name, scheme = 'file') {
    this.scheme = scheme
    this.path = '/' + name
  }
  toString() {
    return this.scheme + '://' + this.path
  }
}

function files(textDocuments, open, edit) {
  const disk = new Map(textDocuments.map((doc) => [String(doc.uri), doc.getText()]))
  const watchers = new Set()
  const current = (uri) => textDocuments.find((doc) => String(doc.uri) === String(uri))
  return {
    current,
    uri: (name) => new Uri(name),
    async read(uri) {
      if (current(uri)) return current(uri)
      if (!disk.has(String(uri))) throw new Error('File not found')
      return open(disk.get(String(uri)), uri.path.slice(1), uri.scheme,
        uri.path.endsWith('.md') ? 'markdown' : 'typescript')
    },
    watch({ baseUri }) {
      const watcher = { baseUri }
      watchers.add(watcher)
      return {
        onDidChange: (cb) => watcher.change = cb,
        onDidCreate: (cb) => watcher.create = cb,
        onDidDelete: (cb) => watcher.delete = cb,
        dispose: () => watchers.delete(watcher),
      }
    },
    write(uri, text) {
      const event = text === undefined ? 'delete' : disk.has(String(uri)) ? 'change' : 'create'
      if (event === 'delete') disk.delete(String(uri))
      else disk.set(String(uri), text)
      const doc = current(uri)
      if (doc && text !== undefined && doc.text !== text) edit(text, doc)
      for (const watcher of watchers)
        if (String(watcher.baseUri) === String(uri)) watcher[event]?.(uri)
    },
  }
}

/** Starts the extension with one Markdown document open, and returns what a person can do and see. */
export function launch(t, { markdown, others = [], cursor = 0, columnWidth = 1088, colors, markdownPreview = true }) {
  const open = (text, name = 'shop.md', scheme = 'file', languageId = 'markdown') => ({
    text,
    uri: new Uri(name, scheme),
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
    focus(doc, viewColumn = 1) {
      const next = doc && { document: doc, viewColumn }
      globalThis.relayEditorTest.window.activeTextEditor = next
      listeners.active.forEach((cb) => cb(next))
    },
    close(doc) {
      if (globalThis.relayEditorTest.window.activeTextEditor?.document === doc) editor.focus()
      doc.isClosed = true
      textDocuments.splice(textDocuments.indexOf(doc), 1)
      listeners.close.forEach((cb) => cb(doc))
    },
    whileSaving() {},
    get document() { return document },
    /** Replaces the text as typing would. */
    edit(next, document = editor.document) {
      if (document.isClosed) throw new Error('Closed document')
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
    setMarkdownPreview(enabled) {
      markdownPreview = enabled
      listeners.settings.forEach((cb) => cb({ affectsConfiguration: (name) => name === 'relay.markdownPreview.enabled' }))
    },
    setColumnWidth(width) {
      columnWidth = width
      answered.clear()
      listeners.settings.forEach((cb) => cb({ affectsConfiguration: (name) => name === 'relay.columnWidth' }))
    },
  }
  editor.files = files(textDocuments, editor.open, editor.edit)
  editor.revealed = []
  editor.executed = []
  const listeners = { change: [], close: [], active: [], open: [], settings: [] }
  const noop = () => ({ dispose() {} })
  const listen = (list) => (cb) => {
    list.push(cb)
    return { dispose() { list.splice(list.indexOf(cb), 1) } }
  }
  globalThis.relayEditorTest = {
    ColorThemeKind: { Light: 1, HighContrastLight: 4 },
    ViewColumn: { Beside: -2 },
    Uri,
    RelativePattern: class {
      constructor(baseUri, pattern) { Object.assign(this, { baseUri, pattern }) }
    },
    Selection: class {
      constructor(start, end) { Object.assign(this, { start, end }) }
    },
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
      tabGroups: { activeTabGroup: {} },
      visibleTextEditors: [],
      async showTextDocument(doc, column) {
        editor.focus(doc, column)
        return { document: doc, revealRange: (range) => editor.revealed.push([String(doc.uri), column, range]) }
      },
      activeTextEditor: {
        viewColumn: 1,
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
      openTextDocument: editor.files.read,
      createFileSystemWatcher: editor.files.watch,
      getConfiguration: () => ({ get: (key) => ({ columnWidth, colors, 'markdownPreview.enabled': markdownPreview })[key] }),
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
      executeCommand: async (name) => void editor.executed.push(name),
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
  editor.api = require(join(extensionPath, manifest.main)).activate(context)
  return editor
}
