/** Connects Relay commands, editor providers and the side preview to VS Code. */
import { problems } from './problems.mjs'
import * as vscode from 'vscode'
import { preview } from './preview.mjs'
import { compiler } from './compiler.mjs'
import { spelledPath } from '@steamfield/relay/source'
import { renderSvg } from '@steamfield/relay/render'
import { matches, cursorTarget } from './protocol.mjs'
import { languageFeatures } from './language.mjs'
import { markdownPreview } from './markdown.mjs'
import { renamer } from './rename.mjs'
import { drawing, theme } from './settings.mjs'
import { allViews } from './views.mjs'

const { window, workspace, commands, languages } = vscode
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
function span(doc, range) {
  return new vscode.Range(doc.positionAt(range?.start ?? 0), doc.positionAt(range?.end ?? 0))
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

async function markdownDocument(uri) {
  const doc = window.activeTextEditor?.document
  if (!uri && doc?.languageId === 'markdown') return doc
  uri ??= window.tabGroups.activeTabGroup.activeTab?.input?.uri
  if (uri instanceof vscode.Uri) {
    try {
      const opened = await workspace.openTextDocument(uri)
      if (opened.languageId === 'markdown' && !opened.isClosed) return opened
    } catch (error) {
      void window.showWarningMessage('Cannot open ' + uri.path + '. ' + error.message)
      return
    }
  }
  void window.showInformationMessage('Open a Markdown file first.')
}

/** Registers the editor features for this extension session, and returns what VS Code's Markdown preview asks for. */
export function activate(context) {
  const diagnostics = problems(context, notice)
  const temporary = compiler(context, notice)
  const rename = renamer(context, notice)
  const suggestions = compiler(context, notice)
  const repairs = compiler(context, notice)
  // VS Code can ask for fixes from two places at once. A compiler answers only its newest request, so they wait in line.
  let lastSuggestion = Promise.resolve()
  let active,
    views,
    opening = 0,
    listing = 0,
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
        opening++
        listing++
        active?.panel.dispose()
        views?.panel.dispose()
        rename.dispose()
        temporary.cancel()
        suggestions.cancel()
        repairs.cancel()
        diagnostics.dispose()
      },
    },
    register('relay.openSidePreview', async (uri) => {
      const request = ++opening
      const doc = await markdownDocument(uri)
      if (!doc || request !== opening) return
      if (active) return active.open(doc)
      active = preview(context, doc, { notice, save, span }, () => {
        opening++
        active = undefined
      })
    }),
    register('relay.showAllViews', async (uri) => {
      const request = ++listing
      const doc = await markdownDocument(uri)
      if (!doc || request !== listing) return
      views ??= allViews(context, notice, () => {
        listing++
        views = undefined
      })
      views.open(doc)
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
      const result = editor && diagnostics.findingsFor(editor.document)
      if (!result || !matches(result.ticket, key) || !Number.isSafeInteger(index)) return
      const item = result.findings[index]
      if (!item?.expected?.includes(replacement) || typeof replacement !== 'string') return
      const checked = await repairs.request(editor.document, result.ticket, { op: 'repair', items: [item] })
      if (editor !== window.activeTextEditor || diagnostics.findingsFor(editor.document) !== result) return
      if (choices(checked)[0] !== replacement) return
      if (!(await editor.edit((edit) => edit.replace(span(editor.document, item.range), replacement))))
        void window.showWarningMessage('The document changed. Check Problems before retrying.')
    }),
    languages.registerCodeActionsProvider('markdown', {
      async provideCodeActions(doc, range, context, token) {
        const result = diagnostics.findingsFor(doc)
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
            if (!token?.isCancellationRequested && diagnostics.findingsFor(doc) === result)
              return suggestions.request(doc, result.ticket, { op: 'repair', items }, token)
          })
          lastSuggestion = answer.catch(() => {})
          checked = await answer
        } catch (error) {
          if (!token?.isCancellationRequested && diagnostics.findingsFor(doc) === result) notice(error)
          return []
        }
        if (token?.isCancellationRequested || diagnostics.findingsFor(doc) !== result) return []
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
  return markdownPreview(context, notice)
}

/** A cancelled check has no choices. A failed check needs an explanation. */
function choices(checked) {
  if (checked?.error) notice(new Error(checked.error, { cause: checked.cause }))
  return checked?.choices ?? []
}
