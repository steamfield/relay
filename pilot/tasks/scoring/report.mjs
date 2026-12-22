/** Writes the scored pilot as plain text for the moderator. */

function describeTrial(trial) {
  const where = [trial.task, trial.story, `${trial.width} px`, trial.method, trial.variant].filter(Boolean).join(' ')
  if (!trial.outcome && !trial.rank_relay) return `  row ${trial.row}  ${trial.participant}  ${where}  ${trial.excluded}: not run`
  const result = trial.outcome
    ? [trial.outcome, trial.seconds !== '' && `${trial.seconds} s`].filter(Boolean).join(' at ')
    : `ranks relay ${trial.rank_relay}, mermaid ${trial.rank_mermaid}, beautiful ${trial.rank_beautiful}`
  return `  row ${trial.row}  ${trial.participant}  ${where}  ${trial.excluded}: ${result}`
}

/** Formats every criterion, then the trials that were left out and why. */
export function formatReport({ candidate, criteria, excluded, rehearsals }) {
  const met = criteria.filter(({ status }) => status === 'met').length
  const decision =
    met === criteria.length
      ? `All ${met} criteria are met.`
      : `The pilot stays open: ${met} of ${criteria.length} criteria are met.`
  return [
    `Candidate ${candidate ?? 'not recorded yet'}`,
    '',
    ...criteria.map(({ status, name, count }) => `${status.padEnd(10)}  ${name}  [${count}]`),
    '',
    `Excluded trials, not counted above: ${excluded.length}`,
    ...excluded.map(describeTrial),
    `Rehearsal rows, never counted: ${rehearsals.length}`,
    '',
    decision,
    '',
  ].join('\n')
}
