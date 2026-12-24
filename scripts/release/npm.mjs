/** Runs the npm that is installed on this machine. */
import { spawnSync } from 'node:child_process'

/**
 * Runs npm and returns its exit code and output. A failing npm is an answer, not an exception.
 *
 * @param options.terminal - Connects npm to this terminal, so it can ask for a one-time password.
 * @throws {Error} When npm can't be started or is stopped by a signal.
 */
export function runNpm(args, { terminal = false } = {}) {
  const { error, status, signal, stdout, stderr } = spawnSync('npm', args, {
    encoding: 'utf8',
    stdio: terminal ? 'inherit' : 'pipe',
  })
  if (error) throw new Error(`Cannot run npm. Check that it is installed. ${error.message}`, { cause: error })
  if (signal) throw new Error(`npm ${args[0]} was stopped by ${signal}. Run this again.`)
  return { code: status, stdout: stdout ?? '', stderr: stderr ?? '' }
}
