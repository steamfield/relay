/** Runs the installed desktop checks against a verified candidate. */
import { openCandidate } from '../open.mjs'
import { lifecycle } from './lifecycle.mjs'

// VS Code runs in its own process group, so an interrupt has to be passed on for it to close.
const interruption = new AbortController()
for (const name of ['SIGINT', 'SIGTERM']) process.once(name, () => interruption.abort(Error(`Interrupted by ${name}.`)))

const directory = process.argv[2] ?? process.env.RELAY_CANDIDATE ?? '.qa/candidate'
try {
  const candidate = await openCandidate(directory)
  try {
    for (const trusted of [false, true]) await lifecycle(candidate.extension, trusted, interruption.signal)
  } finally {
    await candidate.close()
  }
} catch (cause) {
  console.error(new Error(`Desktop VSIX check failed for ${directory}. ${cause.message}`, { cause }))
  process.exitCode = 1
}
