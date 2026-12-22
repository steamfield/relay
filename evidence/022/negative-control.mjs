/** Exercise mutations in a temporary package. Never replace the developer's running build. */
import { mkdtemp, cp, symlink, readFile, writeFile, rm } from 'node:fs/promises'
import { spawnSync } from 'node:child_process'
import { join, resolve } from 'node:path'
import assert from 'node:assert/strict'

const temp = await mkdtemp('.qa/playground-')
try {
  for (const file of [
    'scripts',
    'apps/web',
    'tests/playground.test.mjs',
    'Examples',
    'Scenarios.md',
    'Language.md',
    'package.json',
    'src/reader/styles.css',
  ])
    await cp(file, join(temp, file), { recursive: true })
  for (const dir of ['dist', 'node_modules']) await symlink(resolve(dir), join(temp, dir))
  const app = join(temp, 'apps/web/playground/index.mjs')
  const original = await readFile(app, 'utf8')
  const faulty = original
    .replace('renderSvg(scene, { layout, theme, step })', 'renderSvg(scene, { layout, theme })')
    .replace('control.disabled = !current', 'control.disabled = false')
    .replace(
      'const target = scope(article.document.markdown, index)',
      'const target = scope(article.document.markdown, 0)',
    )
  const run = (...args) => spawnSync(process.execPath, args, { cwd: temp, encoding: 'utf8' })
  for (const [label, source] of [
    ['faulty', faulty],
    ['restored', original],
  ]) {
    await writeFile(app, source)
    const build = run('scripts/web/build.mjs')
    assert.equal(build.status, 0, build.stderr)
    const result = run('--test', '--test-reporter=tap', 'tests/playground.test.mjs')
    const failures = result.stdout
      .split('\n')
      .filter((line) => line.startsWith('not ok'))
      .map((line) => line.replace(/^not ok \d+ - /, ''))
    console.log(label, failures)
    if (label === 'faulty') {
      for (const start of ['Foreman exports', 'blocked exports', 'Contents targets'])
        assert.ok(
          failures.some((name) => name.startsWith(start)),
          start,
        )
    } else assert.equal(result.status, 0, result.stdout.slice(-1500))
  }
} finally {
  await rm(temp, { recursive: true, force: true })
}
