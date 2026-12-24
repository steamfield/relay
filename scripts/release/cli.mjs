/** Command line for packing, checking and publishing a release. */
import { readFile } from 'node:fs/promises'
import { join, resolve } from 'node:path'
import { setTimeout as wait } from 'node:timers/promises'
import { packRelease } from './archive.mjs'
import { checkRelease } from './check.mjs'
import { runNpm } from './npm.mjs'
import { publishArchive } from './publish.mjs'

const project = resolve(import.meta.dirname, '../..')

const outcomeMessages = {
  published: (spec) => `Published ${spec}.`,
  'already-published': (spec) => `npm already has this archive as ${spec}. Nothing to do.`,
  unconfirmed: (spec, problem) =>
    `Warning: npm accepted ${spec} but doesn't show it yet. Check it with npm view ${spec}.` +
    (problem ? ` ${problem}` : ''),
}

async function readNotes(tag) {
  const { version } = JSON.parse(await readFile(join(project, 'package.json'), 'utf8'))
  const changelog = await readFile(join(project, 'CHANGELOG.md'), 'utf8')
  const release = checkRelease({ tag, version, changelog })
  if (!release.ok) throw new Error(release.message)
  return release.notes
}

const commands = {
  async pack(folder) {
    const { filename, sha256 } = await packRelease({ project, folder: resolve(folder) })
    console.log(`Packed ${filename}\nSHA-256 ${sha256}`)
  },
  async check(tag) {
    await readNotes(tag)
    console.log(`${tag} matches package.json and CHANGELOG.md.`)
  },
  async notes(tag) {
    console.log(await readNotes(tag))
  },
  async publish(folder) {
    const { spec, outcome, problem } = await publishArchive({ folder: resolve(folder), npm: runNpm, wait })
    console.log(outcomeMessages[outcome](spec, problem))
  },
}

const usage = 'Usage: cli.mjs pack <folder> | check <tag> | notes <tag> | publish <folder>'

async function run([command, target, ...extra]) {
  if (!Object.hasOwn(commands, command) || !target || extra.length) throw new Error(usage)
  await commands[command](target)
}

try {
  await run(process.argv.slice(2))
} catch (error) {
  console.error(error.message)
  process.exitCode = 1
}
