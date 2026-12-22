/** Packs the built package for tests that must consume an archive, without the release packaging code. */
import { execFileSync } from 'node:child_process'
import { cpSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'

const project = join(import.meta.dirname, '..')

/** Packs into `directory` and returns the archive path. `change` can edit the package manifest first. */
export function pack(directory, change = () => {}) {
  const stage = mkdtempSync(join(directory, 'package-'))
  cpSync(join(project, 'dist'), join(stage, 'dist'), { recursive: true })
  const manifest = JSON.parse(readFileSync(join(project, 'package.json'), 'utf8'))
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
