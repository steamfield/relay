/** Offers completion and hover for Relay commands in Markdown. */
import * as vscode from 'vscode'
import { compiler } from './compiler.mjs'

const fence = /^[ \t>]*(?:(?:[-+*]|\d{1,9}[.)])[ \t>]+)*(`{3,}|~{3,})[ \t]*([^\s`]*)/

/** A quick look, so that typing elsewhere starts no worker. The worker reads the Markdown properly. */
function inCommand(doc, position) {
  if (!/^[\s>]*%%@/.test(doc.lineAt(position.line).text)) return false
  let open
  for (let line = 0; line < position.line; line++) {
    const [, marks, language] = fence.exec(doc.lineAt(line).text) ?? []
    if (!marks) continue
    if (!open) open = { marks, language }
    else if (!language && marks.startsWith(open.marks)) open = undefined
  }
  return open?.language === 'mermaid'
}

function span(doc, { start, end }) {
  return new vscode.Range(doc.positionAt(start), doc.positionAt(end))
}

function suggestion(doc, { label, kind, detail, text, range }) {
  const kinds = vscode.CompletionItemKind
  const icons = {
    command: kinds.Keyword, part: kinds.Variable, step: kinds.Event,
    view: kinds.Reference, link: kinds.Reference, value: kinds.EnumMember,
  }
  const item = new vscode.CompletionItem(label, icons[kind])
  item.insertText = text
  item.range = span(doc, range)
  item.detail = detail
  return item
}

/** Registers both providers and returns what to dispose. */
export function languageFeatures(context, notice) {
  // One request stops another on the same compiler, and a hover shouldn't stop a completion.
  const compilers = { complete: compiler(context, notice), explain: compiler(context, notice) }
  let generation = 0
  async function ask(op, doc, position, token) {
    if (token?.isCancellationRequested || !inCommand(doc, position)) return
    const ticket = { panel: 'language', generation: ++generation, version: doc.version, uri: doc.uri.toString() }
    try {
      const reply = await compilers[op].request(doc, ticket, { op, offset: doc.offsetAt(position) }, token)
      if (token?.isCancellationRequested || doc.isClosed || doc.version !== ticket.version) return
      if (reply?.error) return notice(new Error(reply.error, { cause: reply.cause }))
      return reply
    } catch (error) {
      notice(error)
    }
  }
  const completion = vscode.languages.registerCompletionItemProvider?.('markdown', {
    async provideCompletionItems(doc, position, token) {
      const reply = await ask('complete', doc, position, token)
      return reply?.items.map((item) => suggestion(doc, item))
    },
  }, '%', '@', ' ', '"', '.')
  const hover = vscode.languages.registerHoverProvider?.('markdown', {
    async provideHover(doc, position, token) {
      const reply = await ask('explain', doc, position, token)
      if (!reply?.explanation) return
      const { form, summary, range } = reply.explanation
      return new vscode.Hover([`\`${form}\``, summary], span(doc, range))
    },
  })
  return {
    dispose() {
      compilers.complete.cancel()
      compilers.explain.cancel()
      completion?.dispose()
      hover?.dispose()
    },
  }
}
