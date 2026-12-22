/** Compares one tool's account of a story with the facts, claim by claim. */

function transferClaims(transfers, timed) {
  const inOrder = transfers.toSorted(
    (a, b) => a.turn - b.turn || a.from.localeCompare(b.from) || a.to.localeCompare(b.to),
  )
  return inOrder.flatMap((transfer, index) => {
    const name = `transfer ${index + 1}`
    const claims = [
      [`${name} turn`, String(transfer.turn)],
      [`${name} sender`, transfer.from],
      [`${name} recipient`, transfer.to],
      [`${name} label`, transfer.label],
      [`${name} refused`, String(transfer.refused)],
    ]
    if (!timed) return claims
    return [
      ...claims,
      [`${name} step`, transfer.step],
      [`${name} departure`, transfer.depart],
      [`${name} arrival`, transfer.arrive],
    ]
  })
}

function stateClaims(states) {
  const seen = {}
  return states
    .toSorted((a, b) => a.at - b.at)
    .flatMap(({ at, node, state, badge }) => {
      seen[node] = (seen[node] ?? 0) + 1
      const name = `${node} status ${seen[node]}`
      return [
        [`${name} time`, at],
        [`${name} state`, state],
        [`${name} text`, badge],
      ]
    })
}

function stepClaims(steps) {
  return steps.flatMap(({ id, caption, start, end }, index) => [
    [`step ${index + 1} ID`, id],
    [`step ${index + 1} caption`, caption],
    [`step ${index + 1} start`, start],
    [`step ${index + 1} end`, end],
  ])
}

/** Times stay numbers so the comparison can allow a tolerance. Everything else is text. */
function claimsOf(account, timed) {
  const claims = [
    ...Object.entries(account.participants).map(([id, label]) => [`participant ${id}`, label]),
    ...Object.entries(account.groups).map(([name, ids]) => [`group ${name}`, ids.toSorted().join(', ')]),
    ...account.links.map((pair) => [`link ${pair}`, 'present']),
    ...transferClaims(account.transfers, timed),
  ]
  if (timed)
    claims.push(
      ['title', account.title],
      ['total time', account.total],
      ['opening time', account.opensAt],
      ...stepClaims(account.steps),
      ...stateClaims(account.states),
    )
  return new Map(claims)
}

function agrees(actual, expected, toleranceMs) {
  if (typeof actual === 'number' && typeof expected === 'number')
    return Math.abs(actual - expected) <= toleranceMs
  return actual === expected
}

/**
 * Checks that a tool tells the same story as the facts.
 *
 * @param timed - False for a tool without a clock or states. Only participants, links and the order
 * of transfers are compared then.
 * @param toleranceMs - Largest accepted difference between two times.
 * @throws {Error} At the first difference, naming the story, the tool, the claim and both values.
 */
export function checkAgreement({ story, tool, facts, account, timed, toleranceMs }) {
  const expected = claimsOf(facts, timed)
  const actual = claimsOf(account, timed)
  for (const claim of new Set([...expected.keys(), ...actual.keys()])) {
    const [found, wanted] = [actual.get(claim), expected.get(claim)]
    if (agrees(found, wanted, toleranceMs)) continue
    throw new Error(
      `Story ${story}: ${tool} disagrees with the facts on ${claim}. Expected ${wanted ?? 'nothing'}, found ${found ?? 'nothing'}.`,
    )
  }
}
