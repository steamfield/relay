/** Connects Relay commands, editor providers and the side preview to VS Code. */
import { problems } from './problems.mjs'
import * as vscode from 'vscode'
import { preview } from './preview.mjs'
import { compiler } from './compiler.mjs'
import { spelledPath } from '@steamfield/relay/source'
import { renderSvg } from '@steamfield/relay/render'
import { cursorTarget } from './protocol.mjs'
import { languageFeatures } from './language.mjs'
import { settingOf } from './look.mjs'
import { markdownPreview } from './markdown.mjs'
import { span } from './ranges.mjs'
import { renamer } from './rename.mjs'
import { repairs } from './repairs.mjs'
import { drawing, mode } from './settings.mjs'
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
  const selectedMode = mode()
  const target = label + ' · ' + (step || 'poster') + ' · ' + selectedMode + ' · wide'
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
  const svg = renderSvg(scene, { mode: selectedMode, step })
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
  const fixes = repairs(context, { diagnostics, notice, register })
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
        fixes.cancel()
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
      const setting = result?.findings?.find((item) => settingOf(item))
      if (!cached && setting) void window.showWarningMessage(setting.message + ' ' + setting.repair)
      if (!view)
        return window.showInformationMessage('Place the cursor inside a valid Relay fence and try again.')
      return save(view, undefined, current)
    }),
    ...fixes.registrations,
  )
  return markdownPreview(context, notice)
}
