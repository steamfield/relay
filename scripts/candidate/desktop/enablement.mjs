/** Changes the installed extension's state through the local Extensions view. */
import assert from 'node:assert/strict'

/**
 * Changes enablement and reloads the same desktop window.
 * @throws {Error} When the requested action or the reloaded window is unavailable.
 */
export async function toggle({ request, page }, enable) {
  await request('extensions')
  await page.locator('.monaco-list-row').filter({ hasText: 'Relay Diagrams' }).first().click()
  const button = (name) => page.getByText(name, { exact: true }).first()
  await button(enable ? 'Enable' : 'Disable').click()
  await button(enable ? 'Disable' : 'Enable').waitFor()
  // Both are still open here, so finding none after the reload shows that disabling closed them.
  if (!enable) assert.deepEqual((await request('status')).panels.sort(), ['Relay · shop.md', 'Views · shop.md'])
  await Promise.all([page.waitForEvent('domcontentloaded'), request('reload')])
}
