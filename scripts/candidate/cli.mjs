/** Command line for building, verifying and freezing a candidate. */
import { execFileSync } from 'node:child_process'
import { mkdtemp, readFile, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { parseArgs } from 'node:util'
import { assemble } from './assemble.mjs'
import { freeze } from './freeze.mjs'
import { verifyManifest } from './manifest.mjs'

const checkout = resolve(import.meta.dirname, '../..')

/** Everything reviewers and participants see or are scored against outside the artifacts. */
const inputs = [
  'Examples',
  'Language.md',
  'Quality-bar.md',
  'Scenarios.md',
  'scripts/candidate',
  'src/layout/advances.json',
  'tests/candidate',
]

const step = (name) => [
  name,
  async ({ project, output, staging }) => {
    const results = await mkdtemp(join(tmpdir(), 'relay-step-'))
    try {
      const file = join(results, 'artifacts.json')
      execFileSync(process.execPath, ['scripts/candidate/steps.mjs', name, output, staging, file], {
        cwd: project,
        stdio: 'inherit',
      })
      return JSON.parse(await readFile(file, 'utf8'))
    } finally {
      await rm(results, { recursive: true, force: true })
    }
  },
]
const steps = Object.fromEntries(['web', 'library', 'site', 'extension', 'guides'].map(step))

const { positionals, values } = parseArgs({
  allowPositionals: true,
  options: {
    'allow-dirty': { type: 'boolean', default: false },
    output: { type: 'string', default: join(checkout, '.qa/candidate') },
  },
})
const [command, directory] = positionals
const commands = {
  build: () =>
    assemble({
      project: checkout,
      output: resolve(values.output),
      allowDirty: values['allow-dirty'],
      steps,
      inputs,
    }),
  verify: () => verifyManifest(resolve(directory ?? values.output)),
  freeze: () => freeze({ from: resolve(values.output), to: resolve(directory) }),
}
if (!commands[command] || (command === 'freeze' && !directory)) {
  console.error('Usage: cli.mjs build [--allow-dirty] | verify [directory] | freeze <directory>  [--output directory]')
  process.exit(1)
}
const manifest = await commands[command]()
console.log(`Candidate ${manifest.candidate} from ${manifest.source.revision}${manifest.source.dirty ? ' with local changes' : ''}`)
for (const { file, bytes, sha256 } of manifest.artifacts) console.log(sha256.slice(0, 12), String(bytes).padStart(9), file)
