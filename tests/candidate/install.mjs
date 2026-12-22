/** Installs the candidate's library the way a maintainer would, without using the network. */
import { execFileSync } from 'node:child_process'
import { copyFileSync, mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'

const site = resolve(import.meta.dirname, '../../apps/site')

/**
 * Returns a temporary project with the library installed. The site's lockfile supplies the exact
 * dependency versions, because npm cannot resolve new ones offline.
 *
 * @throws {Error} When npm cannot install from its cache. The message names the project and the archive.
 */
export function installLibrary(library) {
  const project = mkdtempSync(join(tmpdir(), 'relay-consumer-'))
  const close = () => rmSync(project, { recursive: true, force: true })
  try {
    for (const file of ['package.json', 'package-lock.json']) copyFileSync(join(site, file), join(project, file))
    const quiet = ['--offline', '--ignore-scripts', '--no-audit', '--no-fund']
    for (const step of [['ci'], ['install', '--no-save', library]]) {
      try {
        execFileSync('npm', [...step, ...quiet], { cwd: project, stdio: 'pipe' })
      } catch (cause) {
        throw new Error(`Cannot run npm ${step.join(' ')} in the consumer project for ${library}. ${cause.message}`, { cause })
      }
    }
    return { project, close }
  } catch (error) {
    close()
    throw error
  }
}
