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
 * @throws When npm cannot install from its cache.
 */
export function installLibrary(library) {
  const project = mkdtempSync(join(tmpdir(), 'relay-consumer-'))
  const close = () => rmSync(project, { recursive: true, force: true })
  try {
    for (const file of ['package.json', 'package-lock.json']) copyFileSync(join(site, file), join(project, file))
    const quiet = ['--offline', '--ignore-scripts', '--no-audit', '--no-fund']
    execFileSync('npm', ['ci', ...quiet], { cwd: project, stdio: 'pipe' })
    execFileSync('npm', ['install', '--no-save', ...quiet, library], { cwd: project, stdio: 'pipe' })
    return { project, close }
  } catch (error) {
    close()
    throw error
  }
}
