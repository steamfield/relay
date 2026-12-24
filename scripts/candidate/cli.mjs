/** Command line for building, verifying and freezing a candidate. */
import { join, resolve } from 'node:path'
import { parseArgs } from 'node:util'
import { assemble } from './assemble.mjs'
import { freeze } from './freeze.mjs'
import { verifyManifest } from './manifest.mjs'
import { runStep } from './run-step.mjs'

const checkout = resolve(import.meta.dirname, '../..')

/**
 * Everything reviewers and participants see or are scored against outside the artifacts, and the lockfile
 * of the command, because `source.lockfile` only covers the root's.
 */
const inputs = [
  'Examples',
  'Language.md',
  'Quality-bar.md',
  'Scenarios.md',
  'apps/cli/package-lock.json',
  'pilot',
  'scripts/candidate',
  'scripts/pilot',
  'src/layout/advances.json',
  'tests/candidate',
]

const steps = Object.fromEntries(
  ['web', 'library', 'site', 'extension', 'guides'].map((name) => [name, (options) => runStep(name, options)]),
)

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
