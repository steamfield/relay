/** Saves the selected panel view using VS Code's workbench dialogs. */
import assert from 'node:assert/strict'
import { join } from 'node:path'
import { readFile } from 'node:fs/promises'

/**
 * Verifies the export target and the SVG written into the temporary workspace.
 * @throws {Error} When confirmation, save or SVG content differs from the selection.
 */
export async function exportSvg({ page, root, until }, frame, report) {
  const file = join(root, 'workspace', 'attempt.svg')
  await frame.getByRole('button', { name: 'Export SVG' }).click()
  await page.getByText('Export shop.payments.retry · attempt · light · wide?', { exact: true }).waitFor()
  await page.getByRole('button', { name: /Choose destination/ }).click()
  const input = page.locator('.quick-input-widget input:visible')
  await input.fill(file)
  await input.press('Enter')
  const svg = await until(file, async () => {
    const text = await readFile(file, 'utf8').catch((error) => {
      if (error.code !== 'ENOENT') throw error
    })
    if (text?.trimEnd().endsWith('</svg>')) return text
  })
  assert.match(svg, /^<svg .*data-layout="wide".*<title id="relay-title">Retries<\/title>/)
  assert.match(svg, /Offline worker → Card provider. The retry worker calls the card provider./)
  report('export', 'attempt.svg')
}
