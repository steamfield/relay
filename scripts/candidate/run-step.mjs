/** Runs one real build step inside the exported project, so it uses that project's code and build. */
import { execFileSync } from 'node:child_process'
import { mkdtemp, readFile, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

/**
 * Starts `steps.mjs` as its own process and returns the artifacts it reports.
 *
 * @throws With the step's own message when it fails, keeping the process error as the cause.
 */
export async function runStep(name, { project, output, staging }) {
  const directory = await mkdtemp(join(tmpdir(), 'relay-step-'))
  const report = join(directory, 'report.json')
  try {
    execFileSync(process.execPath, ['scripts/candidate/steps.mjs', name, output, staging, report], {
      cwd: project,
      stdio: 'inherit',
    })
    return JSON.parse(await readFile(report, 'utf8')).artifacts
  } catch (cause) {
    const reason = await readFile(report, 'utf8').then((text) => JSON.parse(text).error, () => cause.message)
    throw new Error(reason, { cause })
  } finally {
    await rm(directory, { recursive: true, force: true })
  }
}
