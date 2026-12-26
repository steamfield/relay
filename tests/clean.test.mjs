import assert from 'node:assert/strict'
import { existsSync, mkdirSync, mkdtempSync, readdirSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { test } from 'node:test'
import { cleanLibrary } from '../scripts/clean.mjs'

test('a build starts without the modules of the one before, and keeps the command and its page', async (t) => {
  const dist = mkdtempSync(join(tmpdir(), 'relay-clean-'))
  t.after(() => rmSync(dist, { recursive: true, force: true }))
  for (const file of ['links.js', 'render/moved.js', 'cli/relay.js', 'preview/app.js']) {
    mkdirSync(dirname(join(dist, file)), { recursive: true })
    writeFileSync(join(dist, file), '')
  }
  await cleanLibrary(dist)
  assert.deepEqual(readdirSync(dist, { recursive: true }).sort(), ['cli', 'cli/relay.js', 'preview', 'preview/app.js'])
})

test('a first build has nothing to clean', async () => {
  const missing = join(tmpdir(), 'relay-clean-missing')
  await cleanLibrary(missing)
  assert.equal(existsSync(missing), false)
})
