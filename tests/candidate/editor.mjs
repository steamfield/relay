/** Stands in for VS Code: one open editor, the calls the packed extension makes, and its webview panel. */
import { execFileSync } from 'node:child_process'
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

const panelOrigin = 'http://relay-panel.test/'
const lineAt = (text, offset) => text.slice(0, offset).split(/\r\n|\n/).length

/** Holds the text of one open editor, with positions reduced to what the extension reads. */
export function editorDocument(initial) {
  let text = initial
  const positionAt = (offset) => ({ offset, line: lineAt(text, offset), column: offset - text.lastIndexOf('\n', offset - 1) })
  return {
    uri: { scheme: 'file', path: '/article.md', toString: () => 'file:///article.md' },
    fileName: 'article.md',
    languageId: 'markdown',
    isClosed: false,
    version: 1,
    getText: () => text,
    positionAt,
    offsetAt: (position) => position.offset,
    replace(next) {
      text = next
      this.version++
    },
  }
}

/** Implements only the VS Code calls the packed extension makes, and records what a user would see. */
export function editorApi({ document, theme, panel, saving }) {
  const listeners = []
  let checked = Promise.withResolvers()
  const seen = {
    saved: [],
    prompts: [],
    warnings: [],
    errors: [],
    commands: new Map(),
    /** Resolves with what Problems lists for the text as it is now. The extension checks it apart from the preview. */
    problems: () => checked.promise,
    changed() {
      checked = Promise.withResolvers()
      for (const listener of listeners) listener({ document, contentChanges: [{}] })
    },
  }
  const editor = { document, selection: { active: document.positionAt(0) }, revealRange() {} }
  const nothing = () => ({ dispose() {} })
  const record = (list) => async (message) => void list.push(message)
  const api = {
    ColorThemeKind: { Light: 1, Dark: 2, HighContrastLight: 4 },
    ViewColumn: { Beside: -2 },
    DiagnosticSeverity: { Error: 0, Warning: 1 },
    Range: class { constructor(start, end) { Object.assign(this, { start, end }) } },
    Selection: class { constructor(anchor, active) { Object.assign(this, { anchor, active }) } },
    Location: class {},
    DiagnosticRelatedInformation: class {},
    Diagnostic: class { constructor(range, message) { Object.assign(this, { range, message }) } },
    RelativePattern: class {},
    Uri: { joinPath: (base, name) => base + name + (name === 'media' ? '/' : '') },
    window: {
      activeTextEditor: editor,
      activeColorTheme: { kind: theme === 'dark' ? 2 : 1 },
      createWebviewPanel: () => panel,
      onDidChangeActiveColorTheme: nothing,
      onDidChangeActiveTextEditor: nothing,
      showTextDocument: async () => editor,
      showInformationMessage: async (message) => {
        seen.prompts.push(message)
        return 'Choose destination'
      },
      showSaveDialog: async () => {
        await saving.before?.()
        return { scheme: 'file', path: '/chosen.svg' }
      },
      showWarningMessage: record(seen.warnings),
      showErrorMessage: record(seen.errors),
    },
    workspace: {
      textDocuments: [document],
      onDidChangeTextDocument(listener) {
        listeners.push(listener)
        return nothing()
      },
      createFileSystemWatcher: () => ({ ...nothing(), onDidChange() {}, onDidCreate() {}, onDidDelete() {} }),
      onDidOpenTextDocument: nothing,
      onDidCloseTextDocument: nothing,
      onDidChangeConfiguration: nothing,
      getConfiguration: () => ({ get: (key) => key === 'columnWidth' ? 1088 : undefined }),
      fs: { writeFile: async (uri, bytes) => seen.saved.push(bytes.toString()) },
    },
    languages: {
      createDiagnosticCollection: () => ({
        ...nothing(),
        set: (uri, problems) => checked.resolve(problems),
        delete: () => checked.resolve([]),
      }),
      registerCodeActionsProvider: nothing,
      registerRenameProvider: nothing,
    },
    commands: {
      registerCommand(name, run) {
        seen.commands.set(name, run)
        return nothing()
      },
    },
  }
  return { api, editor, seen }
}

/** Unpacks the VSIX and loads its host with the given VS Code API, the way the editor would. */
export function activateExtension(vsix, api) {
  const directory = mkdtempSync(join(tmpdir(), 'relay-host-'))
  const context = { extensionPath: join(directory, 'extension'), extensionUri: panelOrigin, subscriptions: [] }
  function dispose() {
    for (const item of context.subscriptions.reverse()) item.dispose()
    rmSync(directory, { recursive: true, force: true })
  }
  execFileSync('unzip', ['-q', vsix, '-d', directory])
  mkdirSync(join(directory, 'node_modules/vscode'), { recursive: true })
  writeFileSync(join(directory, 'node_modules/vscode/index.js'), 'module.exports = globalThis.relayEditorApi')
  globalThis.relayEditorApi = api
  try {
    createRequire(import.meta.url)(join(context.extensionPath, 'host.cjs')).activate(context)
  } finally {
    delete globalThis.relayEditorApi
  }
  return { files: context.extensionPath, dispose }
}

/** Stands in for VS Code's webview panel, passing messages between the extension and a real page. */
export function webviewPanel(page) {
  const finished = new Map()
  let receive, close, rendered
  const panel = {
    active: false,
    reveal() {},
    dispose: () => close(),
    onDidDispose(listener) {
      close = listener
      return { dispose() {} }
    },
    webview: {
      cspSource: panelOrigin,
      asWebviewUri: (uri) => uri,
      onDidReceiveMessage(listener) {
        receive = listener
        return { dispose() {} }
      },
      async postMessage(message) {
        await page.evaluate(deliver, message)
        if (message.op !== 'pending') rendered.resolve()
        return true
      },
    },
  }
  return {
    panel,
    /** Shows the panel's own HTML, script and styles from the unpacked extension. */
    async load(files) {
      await page.exposeFunction('sendToHost', async (message) => {
        await receive(message)
        finished.get(message.op)?.()
      })
      await page.addInitScript(() => (window.acquireVsCodeApi = () => ({ postMessage: window.sendToHost })))
      await page.route(panelOrigin + '**', (route) => {
        const { pathname } = new URL(route.request().url())
        if (pathname === '/') return route.fulfill({ contentType: 'text/html', body: panel.webview.html })
        return route.fulfill({ path: join(files, pathname) })
      })
      await page.goto(panelOrigin)
    },
    /** Returns a promise for the next finished render. Call it before the change that causes one. */
    nextRender() {
      rendered = Promise.withResolvers()
      return rendered.promise
    },
    /** Presses a panel button and waits until the extension has finished acting on it. */
    async press(name, op) {
      const done = new Promise((resolve) => finished.set(op, resolve))
      await page.getByRole('button', { name, exact: true }).click()
      await done
    },
  }
}

/** Runs in the panel page. Resolves after the panel's own listener, which was added first. */
function deliver(message) {
  return new Promise((done) => {
    window.addEventListener('message', () => done(), { once: true })
    window.postMessage(message, '*')
  })
}
