/** What the editor is set to, in the terms Relay draws with. */
import * as vscode from 'vscode'

const { window, workspace } = vscode

export function theme() {
  return [vscode.ColorThemeKind.Light, vscode.ColorThemeKind.HighContrastLight].includes(
    window.activeColorTheme.kind,
  )
    ? 'light'
    : 'dark'
}

/** The theme, and the column width the document will be published at. */
export function drawing(doc) {
  return { theme: theme(), width: workspace.getConfiguration('relay', doc.uri).get('columnWidth') }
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
