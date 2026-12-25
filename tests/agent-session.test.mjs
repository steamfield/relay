/** Holds the agent's session on the site to what the relay command really answers for the same file. */
import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join, resolve } from 'node:path'
import { test } from 'node:test'
import { session } from '../apps/landing/src/agent/session.ts'

const command = resolve(import.meta.dirname, '../dist/cli/relay.js')
const { steps } = session.script

/** The file as it is when a step starts. */
const fileAt = (index) => [...session.files].findLast(([edited]) => edited < index)?.[1].markdown ?? session.before

const printed = (lines) => lines.map((line) => (typeof line === 'string' ? line : line.text)).join('\n')

const checks = steps.flatMap((step, index) => (step.name === 'run' ? [{ ...step, index }] : []))

/** Runs a command from the transcript in a folder that holds `markdown` as the file it names. */
function run(line, markdown, context) {
  const [npx, relay, ...args] = line.split(' ')
  assert.deepEqual([npx, relay], ['npx', 'relay'])
  const folder = mkdtempSync(join(tmpdir(), 'relay-agent-'))
  context.after(() => rmSync(folder, { recursive: true, force: true }))
  const file = join(folder, args.at(-1))
  mkdirSync(dirname(file), { recursive: true })
  writeFileSync(file, markdown)
  const { status, stdout, stderr } = spawnSync(process.execPath, [command, ...args], { cwd: folder, encoding: 'utf8' })
  return { status, printed: (stdout + stderr).trimEnd() }
}

test('the agent is told about one mistake, and both of its requests end with a file that passes', () => {
  assert.deepEqual(checks.map(({ status }) => status), ['error', 'done', 'done'])
})

for (const { args, index, status, output } of checks)
  test(`step ${index + 1} shows what the command prints for the file at that moment`, (context) => {
    assert.deepEqual(run(args, fileAt(index), context), {
      status: status === 'error' ? 1 : 0,
      printed: printed(output),
    })
  })

for (const [index, { markdown, draws }] of session.files)
  test(`step ${index + 1} shows the lines it changes, and says whether the file draws`, (context) => {
    const lines = (text) => text.split('\n').map((line) => line.trim()).filter(Boolean)
    const before = lines(fileAt(index))
    const after = lines(markdown)
    const shown = printed(steps[index].output).split('\n')
    if (steps[index].name === 'write') assert.deepEqual(shown, after.slice(before.length - 1, -1))
    else
      assert.deepEqual(shown, [
        ...before.filter((line, i) => line !== after[i]).map((line) => '- ' + line),
        ...after.filter((line, i) => line !== before[i]).map((line) => '+ ' + line),
      ])
    assert.equal(run('npx relay check docs/checkout.md', markdown, context).status === 0, draws)
  })
