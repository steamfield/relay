import * as vscode from 'vscode'
import { randomBytes } from 'node:crypto'
import { compiler } from './compiler.mjs'
import { basename } from 'node:path'
import { spelledPath } from '@steamfield/relay/source'
import { renderSvg } from '@steamfield/relay/render'
import { matches, panelTarget, cursorTarget } from './protocol.mjs'
import { languageFeatures } from './language.mjs'
import { renamer } from './rename.mjs'
import { drawing, onDrawingChange, theme } from './settings.mjs'
import { allViews } from './views.mjs'

const { window, workspace, commands, languages, Uri } = vscode
const example = [
  '```mermaid',
  'flowchart LR',
  '  app[App] --> worker[Worker]',
  '  %%@relay 1',
  '  %%@step start "The worker receives a job"',
  '  %%@send app -> worker "Start"',
  '  %%@state worker running',
  '```',
  '',
].join('\n')
function markup(web, media) {
  const nonce = randomBytes(24).toString('hex')
  const asset = (name) => web.asWebviewUri(Uri.joinPath(media, name))
  return `<!doctype html><html lang="en"><head><meta charset="utf-8">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src ${web.cspSource} 'unsafe-inline'; script-src 'nonce-${nonce}'; base-uri 'none'; form-action 'none'">
<link rel="stylesheet" href="${asset('panel.css')}"></head><body>
<header><span id="target" role="status">Preparing preview…</span><button id="source" disabled>Reveal source</button><button id="save" disabled>Export SVG</button></header>
<section id="errors" aria-label="Diagnostics"></section>
<main></main><script nonce="${nonce}" src="${asset('panel.js')}"></script></body></html>`
}
function span(doc, range) {
  return new vscode.Range(doc.positionAt(range?.start ?? 0), doc.positionAt(range?.end ?? 0))
}
function problem(doc, item) {
  const text = item.message + ' ' + item.repair
  const diagnostic = new vscode.Diagnostic(
    span(doc, item.range),
    text,
    item.severity === 'warning' ? vscode.DiagnosticSeverity.Warning : vscode.DiagnosticSeverity.Error,
  )
  diagnostic.source = 'Relay'
  diagnostic.code = item.code
  if (item.related)
    diagnostic.relatedInformation = [
      new vscode.DiagnosticRelatedInformation(
        new vscode.Location(doc.uri, span(doc, item.related)),
        'Related source',
      ),
    ]
  return diagnostic
}

function notice(error) {
  console.error('Relay extension operation failed', error)
  void window.showErrorMessage(
    'Relay could not complete the operation. Check the Extension Host log and try again.',
  )
}

async function save(view, step, valid) {
  const { scene } = view
  const label =
    scene.path === 'diagram' ? (scene.title || 'Diagram') + ' · line ' + view.range.line : spelledPath(scene.path)
  const palette = theme()
  const target = label + ' · ' + (step || 'poster') + ' · ' + palette + ' · wide'
  const choice = await window.showInformationMessage(
    'Export ' + target + '?',
    { modal: true },
    'Choose destination',
  )
  if (!choice) return
  const stale = () =>
    window.showWarningMessage('The diagram changed. Select the current diagram and export again.')
  if (!valid()) return stale()
  const uri = await window.showSaveDialog({
    title: 'Export ' + target,
    filters: { SVG: ['svg'] },
    saveLabel: 'Save SVG',
  })
  if (!uri) return
  if (!valid()) return stale()
  if (uri.scheme !== 'file' || !uri.path.toLowerCase().endsWith('.svg'))
    return window.showWarningMessage('Choose a local destination ending in .svg.')
  const svg = renderSvg(scene, { theme: palette, step })
  if (!svg.ok) return window.showErrorMessage(svg.diagnostics[0].message + ' ' + svg.diagnostics[0].repair)
  await workspace.fs.writeFile(uri, Buffer.from(svg.value))
}

function preview(context, diagnostics, initial, closed) {
  const media = Uri.joinPath(context.extensionUri, 'media')
  const panel = window.createWebviewPanel('relay.preview', 'Relay Preview', vscode.ViewColumn.Beside, {
    enableScripts: true,
    localResourceRoots: [media],
    retainContextWhenHidden: true,
  })
  const session = randomBytes(16).toString('hex')
  let generation = 0,
    ticket,
    editor,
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
      !editor.document.isClosed &&
      editor.document.version === key.version &&
      editor.document.uri.toString() === key.uri
    )
  }
  function post(message) {
    if (ready && !disposed) void panel.webview.postMessage(message).then(undefined, notice)
  }
  function show() {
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
    const next = await jobs.request(editor.document, key, { op: 'preview', ...drawing(editor.document) })
    if (!next || !valid(next.ticket)) return
    if (next.error) {
      console.error('Relay preview failed', next.cause)
      post({ op: 'error', message: next.error })
      return
    }
    result = next
    diagnostics.set(
      editor.document.uri,
      result.findings
        .filter((item) => !item.location?.startsWith('colors'))
        .map((item) => problem(editor.document, item)),
    )
    show()
  }
  function refresh(next, delay = 0) {
    clearTimeout(timer)
    diagnostics.clear()
    const changed = editor?.document !== next?.document
    editor = next
    selected = result = ticket = undefined
    post({ op: 'pending', clear: !editor || changed, empty: !editor })
    if (!next) {
      jobs.cancel()
      return
    }
    const doc = next.document
    panel.title = 'Relay · ' + basename(doc.fileName)
    const key = (ticket = {
      panel: session,
      generation: ++generation,
      uri: doc.uri.toString(),
      version: doc.version,
    })
    timer = setTimeout(
      () =>
        compile(key).catch((error) => {
          if (!valid(key)) return
          post({ op: 'error', message: 'Preview unavailable. Reopen Relay to retry.' })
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
    return save(view, step, () => valid(key) && selected?.view === view && selected.step === step)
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
      const source = await window.showTextDocument(editor.document, editor.viewColumn)
      if (!valid(message.ticket) || source.document !== editor.document) return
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
      if (editor?.document === event.document && event.contentChanges.length) refresh(editor, 150)
    }),
    workspace.onDidCloseTextDocument((doc) => {
      if (editor?.document === doc) refresh()
    }),
    window.onDidChangeActiveTextEditor((next) => {
      if (!next) return
      if (next.document === editor?.document) {
        editor = next
        return
      }
      refresh(next.document.languageId === 'markdown' ? next : undefined)
    }),
    ...onDrawingChange(
      () => editor?.document,
      () => refresh(editor),
    ),
    panel.onDidDispose(() => {
      disposed = true
      clearTimeout(timer)
      jobs.cancel()
      diagnostics.clear()
      for (const subscription of subscriptions) subscription.dispose()
      closed()
    }),
  ]
  panel.webview.html = markup(panel.webview, media)
  refresh(initial)
  return {
    panel,
    exportSelected,
    current(doc) {
      return doc === editor?.document && valid(result?.ticket) ? result : undefined
    },
    open(next) {
      if (next.document !== editor?.document || !result) refresh(next)
      panel.reveal()
    },
  }
}

export function activate(context) {
  const diagnostics = languages.createDiagnosticCollection('relay')
  const temporary = compiler(context, notice)
  const rename = renamer(context, notice)
  const suggestions = compiler(context, notice)
  const repairs = compiler(context, notice)
  // VS Code can ask for fixes from two places at once. A compiler answers only its newest request, so they wait in line.
  let lastSuggestion = Promise.resolve()
  let active,
    views,
    operation = 0
  const register = (name, fn) =>
    commands.registerCommand(name, async (...args) => {
      try {
        return await fn(...args)
      } catch (error) {
        notice(error)
      }
    })
  const markdown = () => {
    const editor = window.activeTextEditor
    if (editor?.document.languageId === 'markdown') return editor
    void window.showInformationMessage('Open a Markdown editor first.')
  }
  context.subscriptions.push(
    {
      dispose() {
        active?.panel.dispose()
        views?.panel.dispose()
        rename.dispose()
        temporary.cancel()
        suggestions.cancel()
        repairs.cancel()
        diagnostics.dispose()
      },
    },
    register('relay.openSidePreview', () => {
      const editor = markdown()
      if (!editor) return
      if (active) return active.open(editor)
      active = preview(context, diagnostics, editor, () => {
        active = undefined
      })
    }),
    register('relay.showAllViews', () => {
      const editor = markdown()
      if (!editor) return
      views ??= allViews(context, notice, () => {
        views = undefined
      })
      views.open(editor.document)
    }),
    languages.registerRenameProvider('markdown', rename),
    languageFeatures(context, notice),
    register('relay.insertDiagram', async () => {
      const editor = markdown()
      if (!editor) return
      const at = editor.selection.active
      const before = at.character ? '\n\n' : ''
      if (!(await editor.edit((edit) => edit.insert(at, before + example))))
        void window.showWarningMessage('The document changed. Insert the example again.')
    }),
    register('relay.exportSvg', async () => {
      if (active?.panel.active) return active.exportSelected()
      const editor = markdown()
      if (!editor) return
      const doc = editor.document,
        version = doc.version,
        offset = doc.offsetAt(editor.selection.active)
      const key = { panel: 'editor', generation: ++operation, version, uri: doc.uri.toString() }
      const cached = active?.current(doc)
      const result = cached ?? (await temporary.request(doc, key, { op: 'preview', ...drawing(doc) }))
      if (!cached && key.generation === operation) temporary.cancel()
      const current = () =>
        !doc.isClosed &&
        doc.version === version &&
        key.generation === operation &&
        window.activeTextEditor?.document === doc &&
        (!cached || active?.current(doc) === cached)
      if (!current()) return
      const view = cursorTarget(result, offset)
      if (result?.error) return window.showErrorMessage(result.error)
      const setting = result?.findings?.find((item) => item.location?.startsWith('colors'))
      if (!cached && setting) void window.showWarningMessage(setting.message + ' ' + setting.repair)
      if (!view)
        return window.showInformationMessage('Place the cursor inside a valid Relay fence and try again.')
      return save(view, undefined, current)
    }),
    register('relay.applyRepair', async (key, index, replacement) => {
      const editor = window.activeTextEditor
      const result = editor && active?.current(editor.document)
      if (!result || !matches(result.ticket, key) || !Number.isSafeInteger(index)) return
      const item = result.findings[index]
      if (!item?.expected?.includes(replacement) || typeof replacement !== 'string') return
      const checked = await repairs.request(editor.document, result.ticket, { op: 'repair', items: [item] })
      if (editor !== window.activeTextEditor || active?.current(editor.document) !== result) return
      if (choices(checked)[0] !== replacement) return
      if (!(await editor.edit((edit) => edit.replace(span(editor.document, item.range), replacement))))
        void window.showWarningMessage('The document changed. Check Problems before retrying.')
    }),
    languages.registerCodeActionsProvider('markdown', {
      async provideCodeActions(doc, range, context, token) {
        const result = active?.current(doc)
        if (!result || token?.isCancellationRequested) return []
        const candidates = result.findings.flatMap((item, index) =>
          item.actual && item.expected?.length && item.range && range.intersection(span(doc, item.range))
            ? [{ item, index }]
            : [],
        )
        if (!candidates.length) return []
        const items = candidates.map(({ item }) => item)
        let checked
        try {
          const answer = lastSuggestion.then(() => {
            if (!token?.isCancellationRequested && active?.current(doc) === result)
              return suggestions.request(doc, result.ticket, { op: 'repair', items }, token)
          })
          lastSuggestion = answer.catch(() => {})
          checked = await answer
        } catch (error) {
          if (!token?.isCancellationRequested && active?.current(doc) === result) notice(error)
          return []
        }
        if (token?.isCancellationRequested || active?.current(doc) !== result) return []
        return choices(checked).flatMap((value, i) => {
          const { item, index } = candidates[i]
          if (!value) return []
          const action = new vscode.CodeAction(
            'Replace ' + item.actual + ' with ' + value,
            vscode.CodeActionKind.QuickFix,
          )
          action.command = {
            command: 'relay.applyRepair',
            title: action.title,
            arguments: [result.ticket, index, value],
          }
          return [action]
        })
      },
    }),
  )
}

/** A cancelled check has no choices. A failed check needs an explanation. */
function choices(checked) {
  if (checked?.error) notice(new Error(checked.error, { cause: checked.cause }))
  return checked?.choices ?? []
}
