/**
 * Defines the common account of a story that every tool's source is reduced to before comparison.
 *
 * An account has `participants` (label by ID), `groups` (member IDs by name), `links` (undirected
 * pairs) and `transfers` in turn order. Tools with a clock add `title`, `total`, `opensAt`, `steps`
 * and `states`, all in milliseconds.
 */

const capitalized = (word) => word[0].toUpperCase() + word.slice(1)

/**
 * Writes a participant's status as the one line of text a reader sees on it.
 *
 * @param holder - Label of the holder, `null` when a lockable participant is free, or nothing when
 * the participant is never locked.
 */
export function badge({ state, detail, holder }) {
  const lockable = holder !== undefined
  // A free host is plainly idle and a held one is plainly running, so only another state is worth the space.
  const usual = lockable && state === (holder === null ? 'idle' : 'running')
  const work = detail || (usual ? '' : capitalized(state))
  const lock = lockable && (holder === null ? 'Free' : `Held by ${holder}`)
  return [work, lock].filter(Boolean).join(' · ')
}

/** Names a link between two participants without regard to its direction. */
export function link(from, to) {
  return [from, to].sort().join(' and ')
}

/** Reduces a facts file to the account its three sources must match. */
export function accountOf(facts) {
  const { participants, groups, transfers, title, total, steps } = facts
  const holderLabel = (holder) => (holder === 'nobody' ? null : participants[holder])
  return {
    participants,
    groups,
    transfers,
    title,
    total,
    steps,
    links: transfers.map(({ from, to }) => link(from, to)),
    opensAt: steps.find(({ id }) => id === facts.opensAfter)?.settled,
    states: facts.states.map(({ at, node, state, detail, holder }) => ({
      at,
      node,
      state,
      badge: badge({ state, detail, holder: holder && holderLabel(holder) }),
    })),
  }
}
