// Disposable-profile test controller. Never bundled into the product.
const vscode = require('vscode')
const fs = require('node:fs/promises')
const { join, basename } = require('node:path')
const { window, commands, workspace, languages } = vscode
const root = process.env.RELAY_DESKTOP_TEST
const folder = workspace.workspaceFolders?.[0]?.uri.fsPath
async function status() {
  const editor = window.visibleTextEditors.find((e) => e.document.languageId === 'markdown')
  const doc = editor?.document
  return {
    version: vscode.version,
    trusted: workspace.isTrusted,
    installed: !!vscode.extensions.getExtension('relay-local.relay-diagrams'),
    file: doc && basename(doc.fileName),
    text: doc?.getText(editor.selection),
    offset: editor && doc.offsetAt(editor.selection.active),
    dirty: doc?.isDirty,
    revision: doc?.version,
    diagnostics:
      doc &&
      languages
        .getDiagnostics(doc.uri)
        .filter((d) => d.source === 'Relay')
        .map((d) => ({
          text: doc.getText(d.range),
          line: d.range.start.line,
          column: d.range.start.character,
          code: d.code,
        })),
  }
}
async function handle({ command, name, from, to }) {
  if (command === 'open') {
    const doc = await workspace.openTextDocument(join(folder, name))
    await window.showTextDocument(doc, vscode.ViewColumn.One)
  } else if (command === 'edit') {
    const editor = window.visibleTextEditors.find((e) => e.document.languageId === 'markdown')
    const doc = editor.document,
      index = doc.getText().indexOf(from)
    if (index < 0) throw Error('Missing ' + from)
    const edit = new vscode.WorkspaceEdit()
    edit.replace(doc.uri, new vscode.Range(doc.positionAt(index), doc.positionAt(index + from.length)), to)
    if (!(await workspace.applyEdit(edit))) throw Error('Edit failed')
  } else if (command === 'fix' || command === 'actions') {
    const editor = window.activeTextEditor
    const actions = await commands.executeCommand(
      'vscode.executeCodeActionProvider',
      editor.document.uri,
      editor.selection,
      'quickfix',
    )
    if (command === 'actions')
      return actions.filter((x) => x.command?.command === 'relay.applyRepair').map((x) => x.title)
    const action = actions.find((x) => x.title === 'Replace worer with worker')
    if (!action) throw Error('No Relay repair. Found ' + JSON.stringify(actions))
    await commands.executeCommand(action.command.command, ...action.command.arguments)
  } else if (command === 'theme')
    await workspace
      .getConfiguration('workbench')
      .update('colorTheme', 'Light Modern', vscode.ConfigurationTarget.Global)
  else if (command === 'peer')
    await vscode.extensions.getExtension('relay-spike.relay-markdown-peer').activate()
  else if (command !== 'status') {
    if (
      ![
        'relay.openSidePreview',
        'relay.insertDiagram',
        'markdown.showPreviewToSide',
        'undo',
        'workbench.action.closeActiveEditor',
      ].includes(command)
    )
      throw Error('Unexpected test command')
    await commands.executeCommand(command)
  }
  return status()
}
exports.activate = (context) => {
  if (!root || folder !== join(root, 'workspace')) return
  let busy = false
  const timer = setInterval(async () => {
    if (busy) return
    busy = true
    try {
      const input = join(root, 'request.json')
      const req = JSON.parse(await fs.readFile(input, 'utf8'))
      await fs.rm(input)
      const result = await handle(req).then(
        (value) => ({ value }),
        (error) => ({ error: String(error) }),
      )
      await fs.writeFile(join(root, 'out.json'), JSON.stringify(result))
      await fs.rename(join(root, 'out.json'), join(root, 'response.json'))
    } catch (error) {
      if (error.code !== 'ENOENT') console.error(error)
    } finally {
      busy = false
    }
  }, 80)
  context.subscriptions.push({
    dispose() {
      clearInterval(timer)
    },
  })
}
