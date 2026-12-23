/** Rename Symbol on the ID of a part, in every place that means that part. */
import * as vscode from 'vscode'
import { compiler } from './compiler.mjs'

/** @returns A rename provider for Markdown. It refuses by throwing, and VS Code shows the message. */
export function renamer(context, notice) {
  const jobs = compiler(context, notice)
  let generation = 0

  async function ask(doc, position, job) {
    const { version } = doc
    const ticket = { panel: 'rename', generation: ++generation, uri: doc.uri.toString(), version }
    const result = await jobs.request(doc, ticket, { ...job, offset: doc.offsetAt(position) })
    if (!result || doc.version !== version) throw new Error('The document changed. Rename again.')
    if (result.error) console.error('Relay rename failed', result.cause)
    if (result.error || result.refused) throw new Error(result.error ?? result.refused)
    return result
  }
  const span = (doc, range) => new vscode.Range(doc.positionAt(range.start), doc.positionAt(range.end))

  return {
    dispose: jobs.cancel,
    async prepareRename(doc, position) {
      const { part, range } = await ask(doc, position, { op: 'part' })
      return part && { range: span(doc, range), placeholder: part.id }
    },
    async provideRenameEdits(doc, position, next) {
      const { edits } = await ask(doc, position, { op: 'rename', next })
      const changes = new vscode.WorkspaceEdit()
      for (const { range, text } of edits) changes.replace(doc.uri, span(doc, range), text)
      return changes
    },
  }
}
