/** Checks who draws the diagrams in VS Code's own Markdown preview in each extension state. */
import assert from 'node:assert/strict'

/**
 * Opens a fresh Markdown preview and checks every diagram in document order.
 *
 * @param enabled - Whether Relay is on, and so draws them. Otherwise VS Code's Mermaid does.
 * @throws {Error} When the preview fails to open or the other one drew a diagram.
 */
export async function markdown({ request, side }, stage, enabled, report) {
  await request('relay-walkthrough.md')
  await request('markdown.showPreviewToSide')
  const frame = await side(enabled ? '[data-relay-fence] figure[data-type=sequence]' : 'svg[aria-roledescription=sequence]')
  const diagrams = await frame
    .locator('svg[aria-roledescription], figure.relay-figure')
    .evaluateAll((nodes) => nodes.map((node) => node.getAttribute('aria-roledescription') ?? 'relay'))
  assert.deepEqual(diagrams, enabled ? ['relay', 'relay', 'relay', 'relay'] : ['flowchart-v2', 'flowchart-v2', 'flowchart-v2', 'sequence'])
  report('Markdown ' + stage, diagrams)
  await request('workbench.action.closeActiveEditor')
}
