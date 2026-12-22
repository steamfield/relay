/** Runs the installed desktop checks against a verified candidate. */
import { openCandidate } from '../open.mjs'
import { lifecycle } from './lifecycle.mjs'

const directory = process.argv[2] ?? process.env.RELAY_CANDIDATE ?? '.qa/candidate'
try {
  const candidate = await openCandidate(directory)
  try {
    for (const trusted of [false, true]) await lifecycle(candidate.extension, trusted)
  } finally {
    await candidate.close()
  }
} catch (cause) {
  console.error(new Error(`Desktop VSIX check failed for ${directory}. ${cause.message}`, { cause }))
  process.exitCode = 1
}
