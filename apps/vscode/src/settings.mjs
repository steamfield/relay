/** What the editor is set to, in the terms Relay draws with. */
import * as vscode from 'vscode'

const { window, workspace } = vscode

/** The Relay mode closest to the editor's color theme. */
export function mode() {
  return [vscode.ColorThemeKind.Light, vscode.ColorThemeKind.HighContrastLight].includes(
    window.activeColorTheme.kind,
  )
    ? 'light'
    : 'dark'
}

/** VS Code underlines a width outside the setting's limits, but still hands it over. */
function columnWidth(width) {
  return Number.isFinite(width) ? Math.min(1088, Math.max(480, Math.round(width))) : 1088
}

// Settings can be proxies. The worker can only receive their JSON values.
const plain = (value) => (value === undefined ? undefined : JSON.parse(JSON.stringify(value)))

/** The mode, theme, colors and column width the document will be published at. */
export function drawing(doc) {
  const settings = workspace.getConfiguration('relay', doc.uri)
  return {
    mode: mode(),
    width: columnWidth(settings.get('columnWidth')),
    // VS Code hands over an empty text for a name nobody set.
    theme: plain(settings.get('theme') || undefined),
    colors: plain(settings.get('colors')),
  }
}

/** The settings that change a drawing. */
export const drawingSettings = ['relay.columnWidth', 'relay.theme', 'relay.colors']

/** Calls back when a change to the settings or the color theme makes a drawing of this document stale. */
export function onDrawingChange(current, redraw) {
  return [
    window.onDidChangeActiveColorTheme(redraw),
    workspace.onDidChangeConfiguration((event) => {
      const doc = current()
      if (doc && drawingSettings.some((key) => event.affectsConfiguration(key, doc.uri)))
        redraw()
    }),
  ]
}
