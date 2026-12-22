/** Writes zip files whose bytes depend only on the names and contents of the files inside. */
import { execFileSync } from 'node:child_process'
import { chmod, copyFile, mkdir, mkdtemp, readdir, rm, utimes } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { dirname, join, relative, resolve } from 'node:path'

const epoch = new Date('1980-01-01T00:00:00Z')

/**
 * Zips the contents of a directory with sorted entries, fixed times and fixed permissions.
 * The input files keep their own times and permissions. An existing output file is replaced.
 *
 * @throws When the directory is missing, is empty, or contains a link or special file.
 */
export async function archive(directory, output) {
  const names = []
  for (const entry of await readdir(directory, { recursive: true, withFileTypes: true })) {
    const path = join(entry.parentPath, entry.name)
    if (entry.isDirectory()) continue
    if (!entry.isFile()) throw new Error(`Cannot archive ${path}: only regular files are allowed.`)
    names.push(relative(directory, path))
  }
  if (!names.length) throw new Error(`Cannot archive ${directory}: it contains no files.`)
  names.sort()
  const staging = await mkdtemp(join(tmpdir(), 'relay-archive-'))
  try {
    for (const name of names) {
      const copy = join(staging, 'files', name)
      await mkdir(dirname(copy), { recursive: true })
      await copyFile(join(directory, name), copy)
      await chmod(copy, 0o644)
      await utimes(copy, epoch, epoch)
    }
    const zip = join(staging, 'out.zip')
    // Zip stores local time, so the zone has to be fixed as well.
    execFileSync('zip', ['-q', '-X', '-D', zip, '-@'], {
      cwd: join(staging, 'files'),
      input: names.join('\n') + '\n',
      env: { ...process.env, TZ: 'UTC' },
    })
    await copyFile(zip, resolve(output))
  } finally {
    await rm(staging, { recursive: true, force: true })
  }
}
