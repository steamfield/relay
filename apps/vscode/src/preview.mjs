/** Keeps the side preview on the last Markdown document, even after its editor closes. */
import * as vscode from 'vscode'
import { randomBytes } from 'node:crypto'
import { basename } from 'node:path'
import { compiler } from './compiler.mjs'
import { matches, panelTarget } from './protocol.mjs'
import { drawing, onDrawingChange } from './settings.mjs'

const { window, workspace, Uri } = vscode

function markup(web, media) {
  const nonce = randomBytes(24).toString('hex')
  const asset = (name) => web.asWebviewUri(Uri.joinPath(media, name))
  return `<!doctype html><html lang="en"><head><meta charset="utf-8">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src ${web.cspSource} 'unsafe-inline'; font-src ${web.cspSource}; script-src 'nonce-${nonce}'; base-uri 'none'; form-action 'none'">
<link rel="stylesheet" href="${asset('panel.css')}"></head><body>
<header><span id="target" role="status">Preparing preview…</span><button id="source" disabled>Reveal source</button><button id="save" disabled>Export SVG</button></header>
<section id="errors" aria-label="Diagnostics"></section>
<main></main><script nonce="${nonce}" src="${asset('panel.js')}"></script></body></html>`
}

function watch(uri, reload, missing) {
  if (!uri.scheme || uri.scheme === 'untitled') return
  const watcher = workspace.createFileSystemWatcher(new vscode.RelativePattern(uri, '*'))
  watcher.onDidChange(reload)
  watcher.onDidCreate(reload)
  watcher.onDidDelete(() => missing('The file was deleted. Waiting for it to return.'))
  return watcher
}

/** Opens a preview that follows Markdown focus and keeps reading the selected file. */
export function preview(context, initial, { notice, save, span }, closed) {
  const media = Uri.joinPath(context.extensionUri, 'media')
  const panel = window.createWebviewPanel('relay.preview', 'Relay Preview', vscode.ViewColumn.Beside, {
    enableScripts: true,
    localResourceRoots: [media],
    retainContextWhenHidden: true,
  })
  const session = randomBytes(16).toString('hex')
  let generation = 0,
    ticket,
    doc,
    version,
    column,
    watcher,
    status,
    reading = 0,
    result,
    selected,
    timer,
    ready = false,
    disposed = false
  const jobs = compiler(context, notice)
  function valid(key) {
    return (
      !disposed &&
      matches(ticket, key) &&
      !doc.isClosed &&
      doc.version === version &&
      doc.uri.toString() === key.uri
    )
  }
  function post(message) {
    if (ready && !disposed) void panel.webview.postMessage(message).then(undefined, notice)
  }
  function show() {
    if (status) return post(status)
    if (!result || !valid(result.ticket)) return
    const { ticket, html, findings, views } = result
    post({
      op: 'render',
      ticket,
      html,
      findings,
      roots: views?.map((root) =>
        root.map((v) => ({ path: v.scene.path, title: v.scene.title, line: v.range.line })),
      ),
    })
  }
  async function compile(key) {
    if (!valid(key)) return
    const next = await jobs.request(doc, key, { op: 'preview', ...drawing(doc) })
    if (!next || !valid(next.ticket)) return
    if (next.error) {
      console.error('Relay preview failed', next.cause)
      failed(next.error)
      return
    }
    result = next
    show()
  }
  function failed(message) {
    ticket = undefined
    status = { op: 'error', message }
    post(status)
  }
  const unavailable = () => status?.op === 'pending'
  function missing(message) {
    reading++
    clearTimeout(timer)
    selected = result = ticket = undefined
    status = { op: 'pending', clear: false, message }
    post(status)
  }
  async function reload() {
    const request = ++reading
    let next
    try {
      next = await workspace.openTextDocument(doc.uri)
    } catch (error) {
      if (request === reading) missing('Cannot read ' + doc.fileName + '. ' + error.message)
      return
    }
    if (request !== reading || next.isClosed || next.languageId !== 'markdown') return
    // VS Code closes and reopens documents by itself. The same text keeps its drawing, step and playback.
    if (result && !status && doc.version === version && next.getText() === doc.getText()) {
      doc = next
      version = next.version
    } else if (next !== doc || !valid(ticket)) refresh(next)
  }
  function follow(next, viewColumn) {
    reading++
    const changed = doc?.uri.toString() !== next.uri.toString()
    if (changed) {
      watcher?.dispose()
      watcher = watch(next.uri, reload, missing)
      column = undefined
    }
    column = viewColumn ?? column
    if (next !== doc || !ticket) refresh(next, 0, changed)
  }
  function refresh(next, delay = 0, clear = false) {
    clearTimeout(timer)
    doc = next
    version = doc.version
    status = selected = result = undefined
    post({ op: 'pending', clear })
    panel.title = 'Relay · ' + basename(doc.fileName)
    const key = (ticket = {
      panel: session,
      generation: ++generation,
      uri: doc.uri.toString(),
      version,
    })
    timer = setTimeout(
      () =>
        compile(key).catch((error) => {
          if (!valid(key)) return
          failed('Preview unavailable. Reopen Relay to retry.')
          notice(error)
        }),
      delay,
    )
  }
  function exportSelected() {
    if (!selected || !valid(result?.ticket))
      return window.showInformationMessage('Select a current Relay diagram first.')
    const key = ticket
    const { view, step } = selected
    // Playback can finish another step while a dialog is open. The chosen one is still what's exported.
    return save(view, step, () => valid(key) && selected?.view === view)
  }
  async function receive(message) {
    if (message?.op === 'ready' && !ready) {
      ready = true
      show()
      return
    }
    if (!valid(message?.ticket)) return
    const action = panelTarget(result, message)
    if (!action) return
    if (action.op === 'reveal') {
      const source = await window.showTextDocument(doc, column ?? vscode.ViewColumn.Beside)
      if (!valid(message.ticket) || source.document !== doc) return
      const range = span(source.document, action.range)
      source.selection = new vscode.Selection(range.start, range.end)
      source.revealRange(range)
    } else {
      selected = action
      if (action.op === 'export') await exportSelected()
    }
  }
  const subscriptions = [
    panel.webview.onDidReceiveMessage((message) => receive(message).catch(notice)),
    workspace.onDidChangeTextDocument((event) => {
      if (doc === event.document && event.contentChanges.length) refresh(doc, 150)
    }),
    workspace.onDidCloseTextDocument((closedDoc) => {
      if (doc !== closedDoc) return
      if (doc.uri.scheme === 'untitled') missing('The untitled document was closed.')
      else if (!unavailable()) void reload()
    }),
    window.onDidChangeActiveTextEditor((next) => {
      if (next?.document.languageId === 'markdown') follow(next.document, next.viewColumn)
    }),
    ...onDrawingChange(
      () => doc,
      () => {
        if (!unavailable() && !doc.isClosed) refresh(doc)
      },
    ),
    panel.onDidDispose(() => {
      disposed = true
      reading++
      watcher?.dispose()
      clearTimeout(timer)
      jobs.cancel()
      for (const subscription of subscriptions) subscription.dispose()
      closed()
    }),
  ]
  panel.webview.html = markup(panel.webview, media)
  function openDocument(next) {
    const editor = window.activeTextEditor
    const visible = editor?.document === next
      ? editor
      : window.visibleTextEditors.find((candidate) => candidate.document === next)
    follow(next, visible?.viewColumn)
  }
  openDocument(initial)
  return {
    panel,
    exportSelected,
    current(source) {
      return source === doc && valid(result?.ticket) ? result : undefined
    },
    open(next) {
      openDocument(next)
      panel.reveal()
    },
  }
}
