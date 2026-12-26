/** Checks installation and removal in a single trust mode. */
import assert from 'node:assert/strict'
import { basename } from 'node:path'
import { withProfile } from './profile.mjs'
import { markdown } from './markdown.mjs'
import { author } from './authoring.mjs'
import { preview, navigate } from './preview.mjs'
import { exportSvg } from './export.mjs'
import { toggle } from './enablement.mjs'

const id = 'steamfield.relay-diagrams'

async function verify(desktop, stage, trusted, enabled, report) {
  const status = await desktop.request('status')
  assert.deepEqual(status, { trusted, enabled, panels: [], network: { connection: 'EPERM', lookup: 'ENOTFOUND' } }, stage + ' host state')
  report(stage, status)
  await markdown(desktop, stage, enabled, report)
}

async function exercise(desktop, trusted, report) {
  await verify(desktop, 'installed', trusted, true, report)
  const frame = await preview(desktop, report)
  await navigate(desktop, frame, report)
  await exportSvg(desktop, frame, report)
  await author(desktop, report)
  await desktop.request('workbench.action.files.saveAll')
  await toggle(desktop, false)
  await verify(desktop, 'disabled', trusted, false, report)
  await toggle(desktop, true)
  await verify(desktop, 'enabled again', trusted, true, report)
  await preview(desktop, report, 'preview after enabling')
}

/**
 * Exercises the installed VSIX through removal.
 * @param signal - Stops the run, closes VS Code and removes its profile when aborted.
 * @throws {Error} When any stage or profile operation fails, or the run is aborted.
 */
export async function lifecycle(extension, trusted, signal) {
  const report = (test, result) => console.log(JSON.stringify({ trusted, test, result }))
  try {
    await withProfile(trusted, signal, async (run, launch) => {
      assert.equal(run('--list-extensions'), '')
      await launch(async (desktop) => {
        if (trusted) await desktop.page.getByRole('button', { name: /Yes, I trust the authors/i }).click()
        await verify(desktop, 'before install', trusted, false, report)
      })
      run('--install-extension', extension, '--force')
      assert.equal(run('--list-extensions'), id)
      report('clean install', id)
      await launch((desktop) => exercise(desktop, trusted, report))
      run('--uninstall-extension', id)
      assert.equal(run('--list-extensions'), '')
      await launch((desktop) => verify(desktop, 'uninstalled', trusted, false, report))
    })
    report('profile removed', true)
  } catch (cause) {
    throw Error(
      `${basename(extension)} failed in ${trusted ? 'trusted' : 'Restricted'} mode. ${cause.message}`,
      { cause },
    )
  }
}
