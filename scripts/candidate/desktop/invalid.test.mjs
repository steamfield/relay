/** Verifies that rejected desktop runs leave no disposable files or running window. */
import assert from 'node:assert/strict'
import { execFileSync, spawn, spawnSync } from 'node:child_process'
import { once } from 'node:events'
import { access, constants, mkdtemp, readdir, readFile, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import test from 'node:test'
import { setTimeout as delay } from 'node:timers/promises'

const runner = join(import.meta.dirname, 'run.mjs')
const candidate = process.env.RELAY_CANDIDATE ?? '.qa/candidate'

const desktop = process.env.RELAY_CODE ?? '/Applications/Visual Studio Code.app/Contents/MacOS/Code'
const available = await access(desktop, constants.X_OK).then(() => true, () => false)
const skip = !(process.platform === 'darwin' && available) && 'needs macOS and VS Code'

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

test('wrong candidate directory names the missing manifest', { skip }, (context) =>
  rejected(
    context,
    [process.execPath, runner, import.meta.dirname],
    {},
    /Cannot read the manifest: .*desktop\/manifest.json/,
  ))

test('missing desktop names the unavailable executable', { skip }, (context) =>
  rejected(
    context,
    [process.execPath, runner, candidate],
    { RELAY_CODE: '/missing/Code' },
    /VS Code executable unavailable at \/missing\/Code/,
  ))

test('sandbox refusal names sandbox-exec and the failed profile', { skip }, (context) =>
  rejected(
    context,
    ['/usr/bin/sandbox-exec', '-p', '(version 1)(allow default)', process.execPath, runner, candidate],
    {},
    /sandbox-exec -f .*offline\.sb/,
  ))

test('an interrupted run closes the desktop, removes its profile and fails', { skip }, async (context) => {
  const [root, tools] = await Promise.all(['relay-interrupt-', 'relay-stand-in-'].map((name) => mkdtemp(join(tmpdir(), name))))
  context.after(() => Promise.all([root, tools].map((path) => rm(path, { recursive: true, force: true }))))
  const started = join(tools, 'pid')
  const executable = (name, body) => writeFile(join(tools, name), `#!/bin/sh\n${body}\n`, { mode: 0o755 })
  await executable('code', `echo $$ > '${started}'\nexec sleep 60`)
  await executable('cli', 'exit 0')
  const run = spawn(process.execPath, [runner, candidate], {
    env: { ...process.env, TMPDIR: root, RELAY_CODE: join(tools, 'code'), RELAY_CLI: join(tools, 'cli') },
    stdio: ['ignore', 'ignore', 'pipe'],
  })
  context.after(() => run.kill('SIGKILL'))
  let stderr = ''
  run.stderr.on('data', (chunk) => (stderr += chunk))
  const exit = once(run, 'exit')
  let pid
  while (!pid && run.exitCode === null) {
    await delay(50)
    pid = Number(await readFile(started, 'utf8').catch(() => ''))
  }
  // A pid of 0 would address this test's own process group.
  assert.ok(pid, `The run ended before it opened the desktop. ${stderr}`)
  context.after(() => {
    try {
      process.kill(pid, 'SIGKILL')
    } catch (error) {
      if (error.code !== 'ESRCH') throw error
    }
  })
  run.kill('SIGINT')
  assert.deepEqual(await exit, [1, null], stderr)
  assert.match(stderr, /Interrupted by SIGINT/)
  assert.throws(() => process.kill(pid, 0), { code: 'ESRCH' })
  assert.deepEqual(await readdir(root), [])
})
