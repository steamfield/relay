/** Mutate an isolated copy of the extension and package it for each run. */
import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { mkdtemp, symlink, cp, readFile, writeFile, rm } from 'node:fs/promises'
import { join, resolve } from 'node:path'
import { tmpdir } from 'node:os'
const work = await mkdtemp(join(tmpdir(), 'relay-vsix-negative-'))
try {
  for (const path of ['node_modules', 'dist', 'Examples']) await symlink(resolve(path), join(work, path))
  for (const path of ['apps/vscode', 'tests/vscode.test.mjs', 'package.json'])
    await cp(path, join(work, path), { recursive: true })
  const mutations = [
    ['protocol', 'expected.panel === actual.panel', 'true', 'wrong document'],
    ['protocol', 'expected.generation === actual.generation', 'true', 'wrong document'],
    ['protocol', 'offset < v.range.end', 'offset <= v.range.end', 'editor and panel'],
    ['protocol', 'text.slice(range.start, range.end) !== actual', 'false', 'source reveal'],
    ['host', 'if (!valid()) return stale()', 'if (false) return stale()', 'packaged commands'],
  ]
  for (const [module, before, after, expected] of mutations) {
    const file = join(work, 'apps/vscode/src/' + module + '.mjs')
    const source = await readFile(file, 'utf8')
    assert.ok(source.includes(before), before)
    await writeFile(file, source.replaceAll(before, after))
    const result = spawnSync(process.execPath, ['--test', 'tests/vscode.test.mjs'], {
      cwd: work,
      encoding: 'utf8',
      maxBuffer: 8000000,
    })
    assert.equal(result.status, 1, before)
    assert.ok(result.stdout.includes('✖ ' + expected), expected)
    console.log('Rejected mutation:', before)
    await writeFile(file, source)
  }
  const restored = spawnSync(process.execPath, ['--test', 'tests/vscode.test.mjs'], {
    cwd: work,
    encoding: 'utf8',
  })
  assert.equal(restored.status, 0, restored.stdout)
  console.log('Restored extension and packed tests passed.')
} finally {
  await rm(work, { recursive: true, force: true })
}
