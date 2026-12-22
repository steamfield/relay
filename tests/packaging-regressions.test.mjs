/** Checks license failures for packages used only by a bundle. */
import assert from 'node:assert/strict'
import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import test from 'node:test'
import { collectNotices } from '../scripts/candidate/notices.mjs'

for (const license of ['missing', 'blank']) {
  test(`a bundled package with a ${license} license file stops the build even with an SPDX identifier`, async (t) => {
    const project = await mkdtemp(join(tmpdir(), 'relay-notices-'))
    t.after(() => rm(project, { recursive: true, force: true }))
    const directory = join(project, 'node_modules/tool/node_modules/@scope/widget')
    await mkdir(directory, { recursive: true })
    await writeFile(join(project, 'package.json'), '{}')
    await writeFile(join(directory, 'package.json'), JSON.stringify({
      name: '@scope/widget', version: '1.2.3', license: 'MIT',
    }))
    if (license === 'blank') await writeFile(join(directory, 'LICENSE.md'), '  \n')
    await assert.rejects(
      collectNotices(project, ['node_modules/tool/node_modules/@scope/widget/index.js']),
      { message: `Cannot write THIRD-PARTY-NOTICES.txt. @scope/widget 1.2.3 has no license text in ${directory}.` },
    )
  })
}
