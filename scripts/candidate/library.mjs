/** Packs the npm archive from the built package, with the install guide as its README. */
import { execFileSync } from 'node:child_process'
import { copyFile, cp, mkdtemp, readFile, rename, rm, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { collectNotices } from './notices.mjs'

async function stageLibrary(project, staging) {
  const manifest = JSON.parse(await readFile(join(project, 'package.json'), 'utf8'))
  delete manifest.scripts
  delete manifest.devDependencies
  manifest.files = ['dist', 'THIRD-PARTY-NOTICES.txt']
  await cp(join(project, 'dist'), join(staging, 'dist'), { recursive: true })
  await copyFile(join(project, 'docs/install.md'), join(staging, 'README.md'))
  await writeFile(join(staging, 'THIRD-PARTY-NOTICES.txt'), await collectNotices(project, []))
  await writeFile(join(staging, 'package.json'), JSON.stringify(manifest, null, 2) + '\n')
}

/**
 * Writes the archive into the output directory and returns its file name.
 *
 * @throws {Error} When staging the build, guide or notices fails, or npm cannot pack the library.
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
