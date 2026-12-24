/** Keeps an archive together with `release.json`, the record of exactly which bytes were packed. */
import { createHash } from 'node:crypto'
import { mkdir, readFile, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { packLibrary } from '../candidate/library.mjs'

const recordFile = 'release.json'
const recordFields = ['name', 'version', 'filename', 'integrity', 'sha256']

/** Returns the hash npm shows for a version, and the one people compare by eye. */
const hashesOf = (bytes) => ({
  integrity: `sha512-${createHash('sha512').update(bytes).digest('base64')}`,
  sha256: createHash('sha256').update(bytes).digest('hex'),
})

/**
 * Packs the built package into a folder, writes `release.json` beside it and returns that record.
 *
 * @throws {Error} When the package isn't built, or the archive or its record can't be written.
 */
export async function packRelease({ project, folder }) {
  await mkdir(folder, { recursive: true })
  const { name, version } = JSON.parse(await readFile(join(project, 'package.json'), 'utf8'))
  const filename = await packLibrary({ project, output: folder })
  const release = { name, version, filename, ...hashesOf(await readFile(join(folder, filename))) }
  await writeFile(join(folder, recordFile), JSON.stringify(release, null, 2) + '\n')
  return release
}

async function readRecord(folder) {
  const path = join(folder, recordFile)
  let release
  try {
    release = JSON.parse(await readFile(path, 'utf8'))
  } catch (cause) {
    throw new Error(`Cannot read ${path}. Use the folder that "cli.mjs pack" wrote. ${cause.message}`, {
      cause,
    })
  }
  const missing = recordFields.filter((field) => typeof release?.[field] !== 'string')
  if (missing.length) throw new Error(`${path} has no ${missing.join(', ')}. Pack the release again.`)
  return release
}

async function readArchive(path) {
  try {
    return await readFile(path)
  } catch (cause) {
    throw new Error(
      `Cannot read ${path}, which ${recordFile} names. Pack the release again. ${cause.message}`,
      { cause },
    )
  }
}

/**
 * Returns the record in a folder and the path of its archive, after hashing the archive again.
 *
 * @throws {Error} When the record or archive can't be read, or the archive isn't the one that was packed.
 */
export async function openRelease(folder) {
  const release = await readRecord(folder)
  const archive = join(folder, release.filename)
  const { integrity, sha256 } = hashesOf(await readArchive(archive))
  if (integrity !== release.integrity || sha256 !== release.sha256)
    throw new Error(
      `${archive} isn't the archive ${recordFile} describes. Download or pack the release again.`,
    )
  return { ...release, archive }
}
