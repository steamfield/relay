/** Publishes one tested archive to npm, once. */
import { openRelease } from './archive.mjs'
import { askIntegrity, findIntegrity } from './registry.mjs'

/** Twenty waits of fifteen seconds: npm can take minutes to show a version it has accepted. */
const confirmationWaits = 20
const confirmationDelay = 15_000

const distTagFor = (version) => (/-rc\.\d+$/.test(version) ? 'rc' : 'latest')

function requireSameArchive(spec, onNpm, packed) {
  if (onNpm !== packed)
    throw new Error(`npm has a different archive for ${spec} and never replaces one. Release a new version.`)
}

/**
 * Hands the archive to npm. It has no `--provenance`, because npm adds that by itself under trusted
 * publishing and refuses the flag on a machine without it, where the first version is published.
 */
async function submit({ archive, version, spec, npm }) {
  const args = ['publish', archive, '--access', 'public', '--tag', distTagFor(version)]
  const { code } = await npm(args, { terminal: true })
  if (code !== 0)
    throw new Error(
      `npm publish failed for ${spec} with exit code ${code}. Fix what npm says above, then run this again.`,
    )
}

/** Waits for npm to show the published archive. Returns the outcome, with npm's last problem if it had one. */
async function confirm({ spec, integrity, npm, wait }) {
  for (let waits = 0; ; waits++) {
    const shown = await askIntegrity({ spec, npm })
    if (shown.integrity) {
      requireSameArchive(spec, shown.integrity, integrity)
      return { outcome: 'published' }
    }
    if (waits === confirmationWaits) return { outcome: 'unconfirmed', problem: shown.problem }
    await wait(confirmationDelay)
  }
}

/**
 * Publishes the archive in a folder unless npm already has it, and returns `{ spec, outcome }`.
 *
 * The outcome is `published`, `already-published`, or `unconfirmed` when npm accepted the archive but
 * doesn't show it yet. An unconfirmed one has the `problem` npm last had, if any.
 *
 * @param options.folder - A folder that `packRelease` wrote.
 * @param options.npm - Runs npm with arguments and returns `{ code, stdout, stderr }`. With
 *   `{ terminal: true }`, npm talks to the person at the terminal and nothing is captured.
 * @param options.wait - Resolves after a number of milliseconds.
 * @throws {Error} When the archive isn't the one that was packed, npm has a different one for the
 *   version, npm gives no clear answer, or npm refuses the archive.
 */
export async function publishArchive({ folder, npm, wait }) {
  const { name, version, integrity, archive } = await openRelease(folder)
  const spec = `${name}@${version}`
  const onNpm = await findIntegrity({ spec, npm, wait })
  if (onNpm !== null) {
    requireSameArchive(spec, onNpm, integrity)
    return { spec, outcome: 'already-published' }
  }
  await submit({ archive, version, spec, npm })
  return { spec, ...(await confirm({ spec, integrity, npm, wait })) }
}
