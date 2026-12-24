/** Runs one build step inside the exported project. `run-step.mjs` starts it there as its own process. */
import { execFileSync } from 'node:child_process'
import { copyFile, readFile, writeFile } from 'node:fs/promises'
import { join, resolve } from 'node:path'
import { archive } from './archive.mjs'
import { packLibrary } from './library.mjs'
import { collectNotices } from './notices.mjs'
import { buildWeb } from '../web/build.mjs'
import { buildSite } from '../../apps/site/build.mjs'
import { buildExtension } from '../../apps/vscode/build.mjs'

const project = resolve(import.meta.dirname, '../..')
const readPackage = async (path) => JSON.parse(await readFile(join(project, path), 'utf8'))

const steps = {
  async web({ output, staging }) {
    // Builds the command as well, because the library step only packs what is already in `dist/`.
    execFileSync('npm', ['run', 'build:cli'], { cwd: project, stdio: 'inherit' })
    const { inputs } = await buildWeb({ output: staging })
    await writeFile(join(staging, 'THIRD-PARTY-NOTICES.txt'), await collectNotices(project, inputs))
    await archive(staging, join(output, 'relay-web.zip'))
    return [{ file: 'relay-web.zip', kind: 'web' }]
  },
  async library({ output }) {
    return [{ file: await packLibrary({ project, output }), kind: 'library' }]
  },
  async site({ output, staging }) {
    const { name, version } = await readPackage('package.json')
    await buildSite({ library: join(output, `${name}-${version}.tgz`), output: staging })
    await archive(staging, join(output, 'relay-example-site.zip'))
    return [{ file: 'relay-example-site.zip', kind: 'site' }]
  },
  async extension({ output }) {
    const { name, version } = await readPackage('apps/vscode/package.json')
    const file = `${name}-${version}.vsix`
    await buildExtension({
      output: join(output, file),
      notices: (inputs) => collectNotices(project, inputs),
    })
    return [{ file, kind: 'extension' }]
  },
  async guides({ output }) {
    await copyFile(join(project, 'docs/author-guide.md'), join(output, 'AUTHOR-GUIDE.md'))
    await copyFile(join(project, 'docs/install.md'), join(output, 'INSTALL.md'))
    return [
      { file: 'AUTHOR-GUIDE.md', kind: 'guide' },
      { file: 'INSTALL.md', kind: 'guide' },
    ]
  },
}

const [name, output, staging, report] = process.argv.slice(2)
try {
  await writeFile(report, JSON.stringify({ artifacts: await steps[name]({ output, staging }) }))
} catch (error) {
  // The parent process only sees an exit code, so the reason travels in the report.
  await writeFile(report, JSON.stringify({ error: error.message }))
  throw error
}
