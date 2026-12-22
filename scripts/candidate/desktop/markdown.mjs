/** Checks VS Code's own Mermaid preview in each extension state. */
import assert from 'node:assert/strict'

/**
 * Opens a fresh Markdown preview and checks every diagram in document order.
 * @throws {Error} When the preview fails to open or another renderer takes over.
 */
export async function markdown({ request, side }, stage, report) {
  await request('relay-walkthrough.md')
  await request('markdown.showPreviewToSide')
  const frame = await side('svg[aria-roledescription=sequence]')
  const diagrams = await frame
    .locator('svg[aria-roledescription], figure.relay-figure')
    .evaluateAll((nodes) => nodes.map((node) => node.getAttribute('aria-roledescription')))
  assert.deepEqual(diagrams, ['flowchart-v2', 'flowchart-v2', 'flowchart-v2', 'sequence'])
  report('Markdown ' + stage, diagrams)
  await request('workbench.action.closeActiveEditor')
}
