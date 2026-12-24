/** Packs the npm archive from the built package, with the repository's README. */
import { execFileSync } from 'node:child_process'
import { access, copyFile, cp, mkdtemp, readFile, rename, rm, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { collectNotices } from './notices.mjs'

/** Written by `apps/cli/build.mjs`: the files bundled into the command, relative to the project. */
const commandInputsFile = '.qa/cli-inputs.json'

const binPaths = (bin) => (typeof bin === 'string' ? [bin] : Object.values(bin))

/** Names the build to run instead of running it, because tests pack while others read `dist/`. */
async function requireBuilt(project, file) {
  try {
    await access(join(project, file))
  } catch (cause) {
    if (cause.code !== 'ENOENT') throw cause
    throw new Error(`${file} is missing. Run npm run build:cli first.`, { cause })
  }
}

/** Returns the files bundled into the package's command, or none when the package has no command. */
async function readCommandInputs(project, { bin }) {
  if (!bin) return []
  for (const file of [...binPaths(bin), commandInputsFile]) await requireBuilt(project, file)
  try {
    return JSON.parse(await readFile(join(project, commandInputsFile), 'utf8'))
  } catch (cause) {
    throw new Error(`Cannot read ${commandInputsFile}. ${cause.message}`, { cause })
  }
}

async function stageLibrary(project, staging) {
  const manifest = JSON.parse(await readFile(join(project, 'package.json'), 'utf8'))
  const commandInputs = await readCommandInputs(project, manifest)
  delete manifest.scripts
  delete manifest.devDependencies
  // The root stays private, so that only an archive that went through here can be published.
  delete manifest.private
  manifest.files = ['dist', 'THIRD-PARTY-NOTICES.txt']
  await cp(join(project, 'dist'), join(staging, 'dist'), { recursive: true })
  for (const file of ['README.md', 'LICENSE']) await copyFile(join(project, file), join(staging, file))
  await writeFile(join(staging, 'THIRD-PARTY-NOTICES.txt'), await collectNotices(project, commandInputs))
  await writeFile(join(staging, 'package.json'), JSON.stringify(manifest, null, 2) + '\n')
}

/**
 * Writes the archive into the output directory and returns its file name. It never builds.
 *
 * @throws {Error} When the package has a command that isn't built, staging the build, README, license or notices fails, or npm cannot pack the library.
 */
export async function packLibrary({ project, output }) {
  const staging = await mkdtemp(join(output, '.relay-library-'))
  try {
    await stageLibrary(project, staging)
    const [packed] = JSON.parse(execFileSync('npm', ['pack', '--ignore-scripts', '--json'], { cwd: staging }))
    await rename(join(staging, packed.filename), join(output, packed.filename))
    return packed.filename
  } catch (cause) {
    throw new Error(`Cannot pack library from ${project}/package.json. ${cause.message}`, { cause })
  } finally {
    await rm(staging, { recursive: true, force: true })
  }
}
