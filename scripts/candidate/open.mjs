/** Unpacks a verified candidate into a temporary directory for checks. */
import { execFileSync } from 'node:child_process'
import { mkdtemp, readdir, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { basename, join, relative, resolve } from 'node:path'
import { verifyManifest } from './manifest.mjs'

/**
 * Verifies and unpacks a candidate. Call `close` to remove the unpacked files.
 * `library` and `extension` are the files in the candidate itself; only `web` and `site` are unpacked.
 *
 * @throws When verification fails, a kind does not have exactly one artifact, or an archive is damaged,
 * holds a link or has an entry that would leave its directory.
 */
export async function openCandidate(directory) {
  const manifest = await verifyManifest(directory)
  const [library, web, site, extension] = ['library', 'web', 'site', 'extension'].map((kind) =>
    resolve(directory, onlyArtifact(manifest, kind)),
  )
  for (const file of [web, site]) checkEntryNames(file)

  const unpacked = await mkdtemp(join(tmpdir(), 'relay-open-'))
  const close = () => rm(unpacked, { recursive: true, force: true })
  try {
    return {
      manifest,
      library,
      web: await unpack(web, join(unpacked, 'web')),
      site: await unpack(site, join(unpacked, 'site')),
      extension,
      close,
    }
  } catch (error) {
    await close()
    throw error
  }
}

function onlyArtifact({ artifacts }, kind) {
  const files = artifacts.filter((artifact) => artifact.kind === kind).map(({ file }) => file)
  if (files.length === 1) return files[0]
  throw new Error(`Cannot open the candidate: expected one ${kind} artifact, found ${files.join(', ') || 'none'}.`)
}

function checkEntryNames(file) {
  const names = unzip(file, '-Z1', file).split('\n')
  const escaping = names.find((name) => name.startsWith('/') || name.split(/[/\\]/).includes('..'))
  if (escaping) throw new Error(`Cannot unpack ${basename(file)}: the entry ${escaping} would leave its directory.`)
}

async function unpack(file, target) {
  unzip(file, '-q', file, '-d', target)
  for (const entry of await readdir(target, { recursive: true, withFileTypes: true })) {
    if (entry.isFile() || entry.isDirectory()) continue
    const name = relative(target, join(entry.parentPath, entry.name))
    throw new Error(`Cannot unpack ${basename(file)}: ${name} is not a regular file.`)
  }
  return target
}

function unzip(file, ...args) {
  try {
    return execFileSync('unzip', args, { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] })
  } catch (error) {
    throw new Error(`Cannot unpack ${basename(file)}: ${error.message}`, { cause: error })
  }
}
