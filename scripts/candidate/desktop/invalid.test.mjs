/** Verifies that rejected desktop runs leave no disposable files or running window. */
import assert from 'node:assert/strict'
import { execFileSync, spawnSync } from 'node:child_process'
import { mkdtemp, readdir, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import test from 'node:test'

const runner = join(import.meta.dirname, 'run.mjs')
const candidate = process.env.RELAY_CANDIDATE ?? '.qa/candidate'

async function rejected(context, args, overrides, reason) {
  const root = await mkdtemp(join(tmpdir(), 'relay-invalid-'))
  context.after(() => rm(root, { recursive: true, force: true }))
  const env = { ...process.env, TMPDIR: root, ...overrides }
  const { status, stdout, stderr, error } = spawnSync(args[0], args.slice(1), { env, encoding: 'utf8' })
  if (error) throw error
  assert.equal(status, 1, stderr)
  assert.equal(stdout, '')
  assert.match(stderr, reason)
  assert.deepEqual(await readdir(root), [])
  assert.ok(!execFileSync('ps', ['-axo', 'command='], { encoding: 'utf8' }).includes(root))
}

test('wrong candidate directory names the missing manifest', (context) =>
  rejected(
    context,
    [process.execPath, runner, import.meta.dirname],
    {},
    /Cannot read the manifest: .*desktop\/manifest.json/,
  ))

test('missing desktop names the unavailable executable', (context) =>
  rejected(
    context,
    [process.execPath, runner, candidate],
    { RELAY_CODE: '/missing/Code' },
    /VS Code executable unavailable at \/missing\/Code/,
  ))

test('sandbox refusal names sandbox-exec and the failed profile', (context) =>
  rejected(
    context,
    ['/usr/bin/sandbox-exec', '-p', '(version 1)(allow default)', process.execPath, runner, candidate],
    {},
    /sandbox-exec -f .*offline\.sb/,
  ))
