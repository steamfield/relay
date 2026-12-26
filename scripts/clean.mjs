/**
 * Empties the library's part of `dist/` before a build, so a module that moved can't still be imported from there.
 * A type error then leaves no library, instead of the one from before.
 */
import { readdir, rm } from 'node:fs/promises'
import { join } from 'node:path'

const dist = 'dist'

/** `apps/cli/build.mjs` writes these two and replaces them itself. */
const built = ['cli', 'preview']

/** What is in `dist/`. A folder that isn't there yet has nothing to remove. */
async function contents() {
  try {
    return await readdir(dist)
  } catch (cause) {
    if (cause.code === 'ENOENT') return []
    throw new Error(`Cannot read ${dist}. ${cause.message}`, { cause })
  }
}

const old = (await contents()).filter((name) => !built.includes(name))
await Promise.all(old.map((name) => rm(join(dist, name), { recursive: true, force: true })))
