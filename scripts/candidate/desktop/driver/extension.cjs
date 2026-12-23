/** Drives only the temporary workspace from inside the desktop extension host. */
const vscode = require('vscode')
const { commands, workspace, window } = vscode
const fs = require('node:fs/promises')
const { join } = require('node:path')
const { connect } = require('node:net')
const { lookup } = require('node:dns/promises')
const root = process.env.RELAY_DESKTOP_TEST
const id = 'relay-local.relay-diagrams'

async function probe() {
  const address = await lookup('example.com').catch((error) => error)
  if (!(address instanceof Error)) throw new Error('A hostname lookup left the sandbox')
  return { connection: await probeConnection(), lookup: address.code }
}

function probeConnection() {
  return new Promise((resolve, reject) => {
    // TEST-NET-1 avoids contacting a real service if the profile regresses.
    const socket = connect(49357, '192.0.2.1')
    socket.once('error', (error) => (error.code === 'EPERM' ? resolve(error.code) : reject(error)))
    socket.once('connect', () => socket.destroy(new Error('Outside connection succeeded')))
    socket.setTimeout(3000, () => socket.destroy(new Error('Expected EPERM, connection timed out')))
  })
}

/** Renames the part first named in shop.md through every rename provider the editor has, as F2 does. */
async function rename(from, to) {
  const { document } = window.visibleTextEditors.find((e) => e.document.fileName.endsWith('/shop.md'))
  const before = document.getText()
  const target = [document.uri, document.positionAt(before.indexOf(from + '['))]
  const { placeholder } = await commands.executeCommand('vscode.prepareRename', ...target)
  const edit = await commands.executeCommand('vscode.executeDocumentRenameProvider', ...target, to)
  if (!(await workspace.applyEdit(edit))) throw Error('Rename was not applied')
  return { placeholder, before, after: document.getText() }
}

async function execute(command) {
  switch (command) {
    case 'status':
      return {
        trusted: workspace.isTrusted,
        enabled: !!vscode.extensions.getExtension(id),
        panels: window.tabGroups.all
          .flatMap((group) => group.tabs)
          .map((tab) => tab.label)
          .filter((title) => /^(Relay|Views) ·/.test(title)),
        network: await probe(),
      }
    case 'shop.md':
    case 'relay-walkthrough.md':
      await window.showTextDocument(await workspace.openTextDocument(join(root, 'workspace', command)), 1)
      return
    case 'edit': {
      const editor = window.visibleTextEditors.find((e) => e.document.fileName.endsWith('/shop.md'))
      const doc = editor.document
      const label = 'Retry worker'
      const start = doc.getText().indexOf(label)
      if (start < 0) throw Error('Missing Retry worker in shop.md')
      const range = new vscode.Range(doc.positionAt(start), doc.positionAt(start + label.length))
      if (!(await editor.edit((edit) => edit.replace(range, 'Offline worker')))) throw Error('Edit failed')
      return doc.isDirty
    }
    case 'rename orders to purchases':
      return rename('orders', 'purchases')
    case 'rename purchases to orders':
      return rename('purchases', 'orders')
    case 'theme':
      return workspace
        .getConfiguration('workbench')
        .update('colorTheme', 'Light Modern', vscode.ConfigurationTarget.Global)
    case 'reload':
      return
    case 'extensions':
      await commands.executeCommand('workbench.extensions.search', '@installed')
      return
    case 'relay.openSidePreview':
    case 'relay.showAllViews':
    case 'markdown.showPreviewToSide':
    case 'workbench.action.closeActiveEditor':
    case 'workbench.action.files.saveAll':
      await commands.executeCommand(command)
      return
    default:
      throw Error('Unknown driver command ' + command)
  }
}

async function respond() {
  const input = join(root, 'request.json')
  const command = await fs.readFile(input, 'utf8').catch((error) => {
    if (error.code !== 'ENOENT') throw error
  })
  if (command === undefined) return
  await fs.rm(input)
  const reply = await execute(command).then(
    (value) => ({ value }),
    (error) => ({ error: error.stack }),
  )
  await fs.writeFile(join(root, 'out.json'), JSON.stringify(reply))
  await fs.rename(join(root, 'out.json'), join(root, 'response.json'))
  if (command === 'reload') await commands.executeCommand('workbench.action.reloadWindow')
}

/**
 * Accepts one request at a time while the isolated window is open.
 * @throws {Error} If the driver cannot register its timer.
 */
exports.activate = (context) => {
  if (!root || workspace.workspaceFolders?.[0]?.uri.fsPath !== join(root, 'workspace')) return
  let busy = false
  const timer = setInterval(async () => {
    if (busy) return
    busy = true
    try {
      await respond()
    } catch (error) {
      console.error(error)
      clearInterval(timer)
    } finally {
      busy = false
    }
  }, 80)
  context.subscriptions.push({ dispose: () => clearInterval(timer) })
}
