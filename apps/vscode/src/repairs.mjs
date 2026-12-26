/** Offers a Quick Fix for a misspelled name in Problems, and makes the edit when someone picks one. */
import * as vscode from 'vscode'
import { compiler } from './compiler.mjs'
import { matches } from './protocol.mjs'
import { span } from './ranges.mjs'

const { window, languages } = vscode

function quickFix({ item, index }, value, ticket) {
  const action = new vscode.CodeAction(
    'Replace ' + item.actual + ' with ' + value,
    vscode.CodeActionKind.QuickFix,
  )
  action.command = {
    command: 'relay.applyRepair',
    title: action.title,
    arguments: [ticket, index, value],
  }
  return action
}

/**
 * Registers the Quick Fix provider and the command it runs.
 *
 * @param register - Registers a command and reports what it throws.
 * @returns `registrations` to dispose with the extension, and `cancel`, which stops both workers.
 */
export function repairs(context, { diagnostics, notice, register }) {
  const suggestions = compiler(context, notice)
  const checks = compiler(context, notice)
  // VS Code can ask for fixes from two places at once. A compiler answers only its newest request, so they wait in line.
  let lastSuggestion = Promise.resolve()

  /** A cancelled check has no choices. A failed check needs an explanation. */
  function choices(checked) {
    if (checked?.error) notice(new Error(checked.error, { cause: checked.cause }))
    return checked?.choices ?? []
  }

  async function applyRepair(key, index, replacement) {
    const editor = window.activeTextEditor
    const result = editor && diagnostics.findingsFor(editor.document)
    if (!result || !matches(result.ticket, key) || !Number.isSafeInteger(index)) return
    const item = result.findings[index]
    if (!item?.expected?.includes(replacement) || typeof replacement !== 'string') return
    const checked = await checks.request(editor.document, result.ticket, { op: 'repair', items: [item] })
    if (editor !== window.activeTextEditor || diagnostics.findingsFor(editor.document) !== result) return
    if (choices(checked)[0] !== replacement) return
    if (!(await editor.edit((edit) => edit.replace(span(editor.document, item.range), replacement))))
      void window.showWarningMessage('The document changed. Check Problems before retrying.')
  }

  async function provideCodeActions(doc, range, _, token) {
    const result = diagnostics.findingsFor(doc)
    if (!result || token?.isCancellationRequested) return []
    const candidates = result.findings.flatMap((item, index) =>
      item.actual && item.expected?.length && item.range && range.intersection(span(doc, item.range))
        ? [{ item, index }]
        : [],
    )
    if (!candidates.length) return []
    const items = candidates.map(({ item }) => item)
    const current = () => !token?.isCancellationRequested && diagnostics.findingsFor(doc) === result
    let checked
    try {
      const answer = lastSuggestion.then(() => {
        if (current()) return suggestions.request(doc, result.ticket, { op: 'repair', items }, token)
      })
      lastSuggestion = answer.catch(() => {})
      checked = await answer
    } catch (error) {
      if (current()) notice(error)
      return []
    }
    if (!current()) return []
    return choices(checked).flatMap((value, i) => (value ? [quickFix(candidates[i], value, result.ticket)] : []))
  }

  return {
    registrations: [
      register('relay.applyRepair', applyRepair),
      languages.registerCodeActionsProvider('markdown', { provideCodeActions }),
    ],
    cancel() {
      suggestions.cancel()
      checks.cancel()
    },
  }
}
