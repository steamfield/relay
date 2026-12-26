import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join, resolve } from 'node:path'
import { test } from 'node:test'

const project = resolve(import.meta.dirname, '..')

/** A folder to clean in, and the script run there as the build runs it. */
function workspace(t) {
  const root = mkdtempSync(join(tmpdir(), 'relay-clean-'))
  t.after(() => rmSync(root, { recursive: true, force: true }))
  const clean = () => spawnSync(process.execPath, [join(project, 'scripts/clean.mjs')], { cwd: root, encoding: 'utf8' })
  return { dist: join(root, 'dist'), clean }
}

test('a build starts without the modules of the one before, and keeps the command and its page', (t) => {
  const { scripts } = JSON.parse(readFileSync(join(project, 'package.json'), 'utf8'))
  assert.match(scripts.build, /^node scripts\/clean\.mjs && tsc /)
  const { dist, clean } = workspace(t)
  for (const file of ['links.js', 'render/moved.js', 'cli/relay.js', 'preview/app.js']) {
    mkdirSync(dirname(join(dist, file)), { recursive: true })
    writeFileSync(join(dist, file), '')
  }
  assert.equal(clean().status, 0)
  assert.deepEqual(readdirSync(dist, { recursive: true }).sort(), ['cli', 'cli/relay.js', 'preview', 'preview/app.js'])
})

test('a first build has nothing to clean', (t) => {
  const { dist, clean } = workspace(t)
  assert.equal(clean().status, 0)
  assert.equal(existsSync(dist), false)
})

test('a build stops when it cannot read what the one before left', (t) => {
  const { dist, clean } = workspace(t)
  writeFileSync(dist, '')
  const { status, stderr } = clean()
  assert.equal(status, 1)
  assert.match(stderr, /Cannot read dist\. ENOTDIR/)
})
