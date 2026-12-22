/** Exercises a nested side preview over an unsaved editor buffer. */
import assert from 'node:assert/strict'

/**
 * Opens Shop and waits for the packaged worker to render the poster.
 * @throws {Error} When the command or the poster is missing.
 */
export async function preview({ request, side }, report, label = 'preview') {
  await request('shop.md')
  await request('relay.openSidePreview')
  const frame = await side('.relay-enter[aria-label="Explore Payments"]')
  const target = await frame.locator('#target').innerText()
  assert.equal(target, 'shop · poster')
  report(label, target)
  return frame
}

/**
 * Checks selection through an edit and a dark to light theme change.
 * @throws {Error} When the editor or panel fails to reflect an action.
 */
export async function navigate({ request }, frame, report) {
  for (const name of ['Explore Payments', 'Explore Retries', 'Attempt']) {
    await frame.getByRole('button', { name, exact: true }).click()
  }
  const target = frame.getByText('shop.payments.retry · attempt', { exact: true })
  await target.waitFor()
  report('nested', await target.innerText())
  assert.equal(await request('edit'), true)
  await frame
    .locator('main:not([inert])')
    .getByText('Offline worker', { exact: true })
    .first()
    .waitFor({ state: 'attached' })
  await target.waitFor()
  report('unsaved', 'Offline worker')
  const theme = () => frame.locator('body').getAttribute('data-vscode-theme-kind')
  assert.equal(await theme(), 'vscode-dark')
  await request('theme')
  await frame
    .locator('body[data-vscode-theme-kind="vscode-light"] main:not([inert]) figure[data-theme=light]:visible')
    .first()
    .waitFor()
  await target.waitFor()
  report('theme', await theme())
}
