/** Decides each pilot criterion from the trials that count. */
import { PANEL_REQUIRED, PANEL_SIZE, preferenceRequired, recoveryTimePercent, tasks } from './protocol.mjs'

const rivalNames = { mermaid: 'stock Mermaid', beautiful: 'Beautiful Mermaid', cinegram: 'Cinegram' }

/** A criterion stays incomplete until everyone it needs has a counted trial, however the early ones went. */
function criterion(name, complete, holds, count) {
  return { name, status: !complete ? 'incomplete' : holds ? 'met' : 'missed', count }
}

function median(values) {
  const sorted = values.toSorted((a, b) => a - b)
  const middle = Math.floor(sorted.length / 2)
  return sorted.length % 2 ? sorted[middle] : (sorted[middle - 1] + sorted[middle]) / 2
}

function passCriteria(name, task, counted) {
  const required = task.people === PANEL_SIZE ? PANEL_REQUIRED : task.people
  return task.stories.map((story) => {
    const trials = counted.filter((trial) => trial.task === name && trial.story === story)
    const passed = trials.filter((trial) => trial.passed).length
    const count = `${passed} passed, ${trials.length} of ${task.people} recorded, ${required} needed`
    return criterion(`${name} ${story}: ${task.label}`, trials.length === task.people, passed >= required, count)
  })
}

function preferenceCriteria(counted) {
  const { stories, widths } = tasks.R1
  const ballots = counted.filter((trial) => trial.task === 'R1')
  const pairings = stories.flatMap((story) =>
    widths.flatMap((width) => Object.keys(preferenceRequired).map((rival) => ({ story, width, rival }))),
  )
  return pairings.map(({ story, width, rival }) => {
    const votes = ballots.filter((ballot) => ballot.story === story && ballot.width === width)
    const wins = votes.filter((ballot) => Number(ballot.rank_relay) < Number(ballot[`rank_${rival}`])).length
    const ties = votes.filter((ballot) => ballot.rank_relay === ballot[`rank_${rival}`]).length
    const required = preferenceRequired[rival]
    const count = `${wins} prefer Relay, ${ties} tied, ${votes.length} of ${PANEL_SIZE} recorded, ${required} needed`
    return criterion(
      `R1 ${story} at ${width} px: Relay over ${rivalNames[rival]}`,
      votes.length === PANEL_SIZE,
      wins >= required,
      count,
    )
  })
}

/** Two authors with the same legibility complaint about Relay's drawing means it needs a fix. */
function complaintCriterion(counted) {
  const { stories, widths, people } = tasks.R1
  const ballots = counted.filter((trial) => trial.task === 'R1')
  const authorsByComplaint = Map.groupBy(
    ballots.filter((ballot) => ballot.complaint),
    (ballot) => ballot.complaint.toLowerCase(),
  )
  const repeated = [...authorsByComplaint]
    .filter(([, rows]) => new Set(rows.map((ballot) => ballot.participant)).size > 1)
    .map(([complaint]) => complaint)
  const needed = stories.length * widths.length * people
  const count = `${repeated.length} repeated${repeated.length ? ` (${repeated.join(', ')})` : ''}, ${ballots.length} of ${needed} ballots recorded`
  return criterion('R1 legibility: no complaint from two authors', ballots.length === needed, !repeated.length, count)
}

function recoveryCriteria(counted) {
  return tasks.recovery.stories.flatMap((story) => {
    const trialsWith = (method) =>
      counted.filter((trial) => trial.task === 'recovery' && trial.story === story && trial.method === method)
    const relay = trialsWith('relay')
    const succeeded = relay.filter((trial) => trial.passed).length
    const success = criterion(
      `recovery ${story}: event found in Relay within 45 s, without waiting a whole cycle`,
      relay.length === PANEL_SIZE,
      succeeded >= PANEL_REQUIRED,
      `${succeeded} passed, ${relay.length} of ${PANEL_SIZE} recorded, ${PANEL_REQUIRED} needed`,
    )
    return [success, ...Object.keys(recoveryTimePercent).flatMap((rival) => rivalCriteria(story, relay, rival, trialsWith(rival)))]
  })
}

function rivalCriteria(story, relay, rival, others) {
  const complete = relay.length === PANEL_SIZE && others.length === PANEL_SIZE
  const recorded = `${relay.length} and ${others.length} of ${PANEL_SIZE} recorded`
  const correct = [relay, others].map((trials) => trials.filter((trial) => trial.correct).length)
  const accuracy = criterion(
    `recovery ${story}: no fewer correct answers than ${rivalNames[rival]}`,
    complete,
    correct[0] >= correct[1],
    `${correct[0]} against ${correct[1]}, ${recorded}`,
  )
  const percent = recoveryTimePercent[rival]
  const medians = [relay, others].map((trials) => median(trials.map((trial) => trial.seconds)))
  // Whole milliseconds, because 0.75 * 20.4 is just under 15.3 in floating point.
  const [relayMs, otherMs] = medians.map((seconds) => Math.round(seconds * 1000))
  const speed = criterion(
    `recovery ${story}: median time at most ${percent}% of ${rivalNames[rival]}`,
    complete,
    relayMs * 100 <= otherMs * percent,
    complete ? `${medians[0]} s against ${medians[1]} s, ${recorded}` : recorded,
  )
  return [accuracy, speed]
}

/**
 * Scores every criterion of the pilot, in the order the sessions run.
 * Excluded and rehearsal trials must already be left out.
 *
 * @returns One `{ name, status, count }` per criterion. `status` is `met`, `missed` or `incomplete`.
 */
export function scoreCriteria(counted) {
  return Object.entries(tasks).flatMap(([name, task]) => {
    if (name === 'R1') return [...preferenceCriteria(counted), complaintCriterion(counted)]
    if (name === 'recovery') return recoveryCriteria(counted)
    return passCriteria(name, task, counted)
  })
}
