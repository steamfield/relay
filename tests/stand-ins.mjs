/** Runs programs in tests with shell scripts in place of the tools they would call. */
import { spawnSync } from 'node:child_process'
import { chmodSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { delimiter, join } from 'node:path'

/** Runs a program with stand-ins, given as shell scripts by name, ahead of the real programs. */
export function runWith(t, standIns, program, args, options = {}) {
  const bin = mkdtempSync(join(tmpdir(), 'relay-stand-ins-'))
  t.after(() => rmSync(bin, { recursive: true, force: true }))
  for (const [name, script] of Object.entries(standIns)) {
    writeFileSync(join(bin, name), `#!/bin/sh\n${script}\n`)
    chmodSync(join(bin, name), 0o755)
  }
  const env = { ...process.env, ...options.env, PATH: bin + delimiter + process.env.PATH }
  const { status, stdout, stderr } = spawnSync(program, args, { encoding: 'utf8', ...options, env })
  return { status, stdout, stderr }
}
