/** What the editor is set to, in the terms Relay draws with. */
import * as vscode from 'vscode'

const { window, workspace } = vscode

/** The Relay theme closest to the editor's color theme. */
export function theme() {
  return [vscode.ColorThemeKind.Light, vscode.ColorThemeKind.HighContrastLight].includes(
    window.activeColorTheme.kind,
  )
    ? 'light'
    : 'dark'
}

/** VS Code underlines a width outside the setting's limits, but still hands it over. */
function columnWidth(doc) {
  const width = workspace.getConfiguration('relay', doc.uri).get('columnWidth')
  return Number.isFinite(width) ? Math.min(1088, Math.max(480, Math.round(width))) : 1088
}

/** The theme, and the column width the document will be published at. */
export function drawing(doc) {
  return { theme: theme(), width: columnWidth(doc) }
}

/** Calls back when a change to the settings or the color theme makes a drawing of this document stale. */
export function onDrawingChange(current, redraw) {
  return [
    window.onDidChangeActiveColorTheme(redraw),
    workspace.onDidChangeConfiguration((event) => {
      if (current() && event.affectsConfiguration('relay.columnWidth', current().uri)) redraw()
    }),
  ]
}
