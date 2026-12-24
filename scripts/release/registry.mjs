/** Asks npm which archive it has for a version. */

const retries = 4
const retryDelay = 5_000

function parseJson({ code, stdout, stderr }) {
  try {
    return { value: JSON.parse(stdout) }
  } catch {
    const said = (stdout.trim() || stderr.trim()).slice(0, 200)
    return { problem: `npm exited with ${code} and printed something that isn't JSON: "${said}"` }
  }
}

/**
 * Asks npm once. Returns `{ integrity }`, with null for a version npm doesn't have, or `{ problem }`.
 *
 * Only npm's own E404 means the version isn't there. Any other failure says nothing about it.
 */
export async function askIntegrity({ spec, npm }) {
  const answer = await npm(['view', spec, 'dist.integrity', '--json'])
  const { code } = answer
  const { value, problem } = parseJson(answer)
  if (problem) return { problem }
  if (code === 0 && typeof value === 'string') return { integrity: value }
  if (code !== 0 && value?.error?.code === 'E404') return { integrity: null }
  const reason = value?.error?.summary ?? JSON.stringify(value).slice(0, 80)
  return { problem: `npm exited with ${code}: ${value?.error?.code ?? 'no error code'}, ${reason}` }
}

/**
 * Returns the integrity npm shows for a version, or null when npm doesn't have it. Retries failures.
 *
 * @throws {Error} When npm gives no clear answer after every retry.
 */
export async function findIntegrity({ spec, npm, wait }) {
  let answer = await askIntegrity({ spec, npm })
  for (let retry = 0; answer.problem && retry < retries; retry++) {
    await wait(retryDelay)
    answer = await askIntegrity({ spec, npm })
  }
  if (answer.problem)
    throw new Error(`Cannot tell whether npm has ${spec}. Try again later. ${answer.problem}`)
  return answer.integrity
}
