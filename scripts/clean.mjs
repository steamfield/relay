/**
 * Empties the library's part of `dist/` before a build, so a module that moved can't still be imported from there.
 * A type error then leaves no library, instead of the one from before.
 */
import { readdir, rm } from 'node:fs/promises'
import { join } from 'node:path'

/** `apps/cli/build.mjs` writes these two and replaces them itself. */
const built = ['cli', 'preview']

/** Removes everything the library's build wrote. A folder that isn't there yet is already clean. */
export async function cleanLibrary(dist) {
  let names
  try {
    names = await readdir(dist)
  } catch (cause) {
    if (cause.code === 'ENOENT') return
    throw new Error(`Cannot read ${dist}. ${cause.message}`, { cause })
  }
  await Promise.all(
    names.filter((name) => !built.includes(name)).map((name) => rm(join(dist, name), { recursive: true, force: true })),
  )
}

if (import.meta.main) await cleanLibrary('dist')
