import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join, resolve } from 'node:path'
import { test } from 'node:test'
import { cleanLibrary } from '../scripts/clean.mjs'

const project = resolve(import.meta.dirname, '..')

test('a build starts without the modules of the one before, and keeps the command and its page', async (t) => {
  const { scripts } = JSON.parse(readFileSync(join(project, 'package.json'), 'utf8'))
  assert.match(scripts.build, /^node scripts\/clean\.mjs && tsc /)
  const root = mkdtempSync(join(tmpdir(), 'relay-clean-'))
  t.after(() => rmSync(root, { recursive: true, force: true }))
  const dist = join(root, 'dist')
  for (const file of ['links.js', 'render/moved.js', 'cli/relay.js', 'preview/app.js']) {
    mkdirSync(dirname(join(dist, file)), { recursive: true })
    writeFileSync(join(dist, file), '')
  }
  execFileSync(process.execPath, [join(project, 'scripts/clean.mjs')], { cwd: root })
  assert.deepEqual(readdirSync(dist, { recursive: true }).sort(), ['cli', 'cli/relay.js', 'preview', 'preview/app.js'])
})

test('a first build has nothing to clean', async () => {
  const missing = join(tmpdir(), 'relay-clean-missing')
  await cleanLibrary(missing)
  assert.equal(existsSync(missing), false)
})
