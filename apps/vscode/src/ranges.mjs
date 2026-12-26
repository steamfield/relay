/** Turns Relay's offsets into VS Code's positions. */
import * as vscode from 'vscode'

/** Gives a range from Relay as the editor's. A finding without a range is at the start of the document. */
export function span(doc, range) {
  return new vscode.Range(doc.positionAt(range?.start ?? 0), doc.positionAt(range?.end ?? 0))
}
