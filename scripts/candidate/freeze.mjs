/** Copies a verified candidate to the location where it is kept. */
import { cp, mkdir, mkdtemp, readdir, rename, rm } from 'node:fs/promises'
import { dirname, join, resolve, sep } from 'node:path'
import { verifyManifest } from './manifest.mjs'

/**
 * Copies `from` to `to` and verifies the copy.
 *
 * @throws When the candidate is dirty or damaged, or `to` already contains files or lies inside `from`.
 */
export async function freeze({ from, to }) {
  const { source } = await verifyManifest(from)
  if (source.dirty) {
    throw new Error(`Cannot freeze ${from}: it was built with local changes. Commit them and build again.`)
  }
  const destination = resolve(to)
  if (`${destination}${sep}`.startsWith(`${resolve(from)}${sep}`)) {
    throw new Error(`Cannot freeze to ${destination}: it is inside the candidate ${from}.`)
  }
  await checkEmpty(destination)
  await mkdir(dirname(destination), { recursive: true })
  // Next to the destination, because a rename only works within one disk.
  const workspace = await mkdtemp(`${destination}-freezing-`)
  try {
    const copy = join(workspace, 'candidate')
    await cp(from, copy, { recursive: true })
    const manifest = await verifyManifest(copy)
    await rename(copy, destination)
    return manifest
  } catch (error) {
    throw new Error(`Cannot freeze ${from} to ${destination}: ${error.message}`, { cause: error })
  } finally {
    await rm(workspace, { recursive: true, force: true })
  }
}

async function checkEmpty(destination) {
  let names
  try {
    names = await readdir(destination)
  } catch (error) {
    if (error.code === 'ENOENT') return
    throw new Error(`Cannot freeze to ${destination}: ${error.message}`, { cause: error })
  }
  if (names.length) throw new Error(`Cannot freeze to ${destination}: it already contains ${names[0]}.`)
}
