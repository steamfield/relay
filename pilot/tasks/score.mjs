/** Command line for scoring a pilot results file: `node pilot/tasks/score.mjs results.csv`. */
import { readFile } from 'node:fs/promises'
import { scoreCriteria } from './scoring/criteria.mjs'
import { readSheet } from './scoring/csv.mjs'
import { columns } from './scoring/protocol.mjs'
import { formatReport } from './scoring/report.mjs'
import { readTrials } from './scoring/trials.mjs'

/**
 * Scores the text of a results file and returns the report.
 *
 * @throws {Error} When a row breaks the protocol. The message names each row.
 */
export function score(text) {
  const trials = readTrials(readSheet(text, columns))
  const rehearsals = trials.filter((trial) => trial.cohort === 'rehearsal')
  const real = trials.filter((trial) => trial.cohort !== 'rehearsal')
  const counted = real.filter((trial) => !trial.excluded)
  return formatReport({
    candidate: trials[0]?.candidate,
    criteria: scoreCriteria(counted),
    excluded: real.filter((trial) => trial.excluded),
    rehearsals,
  })
}

async function scoreFile(file) {
  try {
    return score(await readFile(file, 'utf8'))
  } catch (cause) {
    throw new Error(`${file} was not scored.\n${cause.message}`, { cause })
  }
}

if (import.meta.main) {
  const [file] = process.argv.slice(2)
  try {
    if (!file) throw new Error('Usage: node pilot/tasks/score.mjs <results.csv>')
    process.stdout.write(await scoreFile(file))
  } catch (error) {
    console.error(error.message)
    process.exitCode = 1
  }
}
