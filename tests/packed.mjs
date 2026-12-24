/** Packs the built package for tests that must consume an archive, without the release packaging code. */
import { execFileSync } from 'node:child_process'
import { cpSync, existsSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'

const project = join(import.meta.dirname, '..')

/**
 * Packs into `directory` and returns the archive path. `change` can edit the package manifest first.
 *
 * @throws {Error} When the command isn't built, because npm would pack a `bin` that leads nowhere.
 */
export function pack(directory, change = () => {}) {
  const manifest = JSON.parse(readFileSync(join(project, 'package.json'), 'utf8'))
  for (const file of Object.values(manifest.bin))
    if (!existsSync(join(project, file))) throw new Error(`${file} is missing. Run npm run build:cli first.`)
  const stage = mkdtempSync(join(directory, 'package-'))
  cpSync(join(project, 'dist'), join(stage, 'dist'), { recursive: true })
  delete manifest.scripts
  delete manifest.devDependencies
  manifest.files = ['dist', 'THIRD-PARTY-NOTICES.txt']
  change(manifest)
  writeFileSync(join(stage, 'package.json'), JSON.stringify(manifest))
  writeFileSync(join(stage, 'THIRD-PARTY-NOTICES.txt'), 'Notices from the packed library.\n')
  const [{ filename }] = JSON.parse(
    execFileSync('npm', ['pack', '--ignore-scripts', '--json', '--pack-destination', directory], { cwd: stage }),
  )
  return join(directory, filename)
}
