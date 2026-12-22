/** Checks results rows against the protocol and turns them into trials that can be scored. */
import { cohorts, exclusions, outcomes, tasks } from './protocol.mjs'

const CANDIDATE_ID = /^[0-9a-f]{12}$/
const SECONDS = /^\d+(\.\d+)?$/
const WIDTH = /^[1-9]\d*$/
const RANK = /^[123]$/

// Lookups below use Object.hasOwn so a cell such as "constructor" can't match an inherited property.
const oneOf = (values) => values.join(', ')

function identityProblems(row, candidate) {
  const problems = []
  if (!CANDIDATE_ID.test(row.candidate))
    problems.push(`candidate "${row.candidate}" is not a candidate ID. Copy the 12 characters from manifest.json.`)
  else if (row.candidate !== candidate)
    problems.push(`candidate ${row.candidate} differs from ${candidate} in the first row. Score each candidate in its own file.`)

  if (!Object.hasOwn(cohorts, row.cohort))
    return [...problems, `unknown cohort "${row.cohort}". Use one of: ${oneOf(Object.keys(cohorts))}.`]
  const prefix = cohorts[row.cohort]
  if (!row.participant) problems.push(`participant is missing. Use an ID such as ${prefix}-1.`)
  else if (!new RegExp(`^${prefix}-[1-9]\\d*$`).test(row.participant))
    problems.push(`participant "${row.participant}" must be ${prefix}- and a number. Never record a name.`)
  return problems
}

function placementProblems(row, task) {
  const problems = []
  if (row.cohort !== 'rehearsal' && Object.hasOwn(cohorts, row.cohort) && row.cohort !== task.cohort)
    problems.push(`${row.task} is for ${task.cohort}, not ${row.cohort}.`)
  if (!task.stories.includes(row.story))
    problems.push(`unknown story "${row.story}" for ${row.task}. Use one of: ${oneOf(task.stories)}.`)
  if (!WIDTH.test(row.width) || (task.widths && !task.widths.includes(Number(row.width))))
    problems.push(`width "${row.width}" must be ${task.widths ? task.widths.join(' or ') : 'a whole number of CSS pixels'}.`)
  if (task.methods && !task.methods.includes(row.method))
    problems.push(`unknown method "${row.method}" for ${row.task}. Use one of: ${oneOf(task.methods)}.`)
  if (task.methods && !row.variant) problems.push('variant is missing. Copy its name from pilot/facts/.')
  if (row.excluded && !exclusions.includes(row.excluded))
    problems.push(`unknown exclusion "${row.excluded}". Use one of: ${oneOf(exclusions)}. A failed trial stays in the count.`)
  return problems
}

function rankProblems(row) {
  return ['rank_relay', 'rank_mermaid', 'rank_beautiful']
    .filter((column) => !RANK.test(row[column]))
    .map((column) => `${column} "${row[column]}" must be 1, 2 or 3. Give tied drawings the same rank.`)
}

function outcomeProblems(row, task) {
  const problems = []
  const allowed = outcomes.filter(
    (outcome) => (outcome !== 'waited' || task.methods) && (outcome !== 'timeout' || task.limit),
  )
  if (!allowed.includes(row.outcome))
    problems.push(`unknown outcome "${row.outcome}" for ${row.task}. Use one of: ${oneOf(allowed)}.`)
  else if (row.outcome !== 'pass' && !row.reason) problems.push(`outcome ${row.outcome} needs a reason.`)
  if (task.limit && !row.seconds && row.outcome !== 'timeout')
    problems.push('seconds is missing. Record the stopwatch time, or use the outcome timeout.')
  return problems
}

function rowProblems(row, candidate) {
  const problems = identityProblems(row, candidate)
  if (row.seconds && !SECONDS.test(row.seconds)) problems.push(`seconds "${row.seconds}" is not a number, such as 31.5.`)
  if (!Object.hasOwn(tasks, row.task))
    return [...problems, `unknown task "${row.task}". Use one of: ${oneOf(Object.keys(tasks))}.`]
  const task = tasks[row.task]
  return [...problems, ...placementProblems(row, task), ...(task.ranked ? rankProblems(row) : outcomeProblems(row, task))]
}

/** Applies the time limit: running over it is a failure at the limit, whatever was answered. */
function toTrial(row) {
  const { limit } = tasks[row.task]
  const timedOut = row.outcome === 'timeout' || (limit !== undefined && Number(row.seconds) > limit)
  return {
    ...row,
    width: Number(row.width),
    timedOut,
    seconds: timedOut ? limit : row.seconds && Number(row.seconds),
    passed: row.outcome === 'pass' && !timedOut,
    correct: ['pass', 'waited'].includes(row.outcome) && !timedOut,
  }
}

/** Names the comparison a trial belongs to. Width separates trials only where each width is scored alone. */
function slotOf({ cohort, task, story, width, method }) {
  return [cohort === 'rehearsal' ? 'rehearsal' : '', task, story, tasks[task].widths && width, tasks[task].methods && method]
    .filter(Boolean)
    .join(' ')
}

/** Finds repeated trials, and trials beyond the number of people a comparison takes. */
function repeatProblems(trials) {
  const problems = []
  const seen = new Map()
  const counted = new Map()
  for (const trial of trials) {
    const slot = slotOf(trial)
    const repeatKeys = [`${slot} ${trial.participant} variant ${trial.variant}`]
    if (!trial.excluded) repeatKeys.push(`${slot} ${trial.participant} counted`)
    const earlier = repeatKeys.map((key) => seen.get(key)).find(Boolean)
    if (earlier) {
      problems.push(`Row ${trial.row}: duplicates row ${earlier}, ${trial.participant} on ${slot}. Keep the first attempt.`)
      continue
    }
    for (const key of repeatKeys) seen.set(key, trial.row)
    if (trial.excluded || trial.cohort === 'rehearsal') continue

    counted.set(slot, (counted.get(slot) ?? 0) + 1)
    const { people } = tasks[trial.task]
    if (counted.get(slot) > people)
      problems.push(`Row ${trial.row}: ${slot} already has ${people} counted. Mark the trial this one replaces as excluded.`)
  }
  return problems
}

/**
 * Validates every row and returns the trials.
 *
 * @throws {Error} Listing each problem on its own line with its row number.
 */
export function readTrials(rows) {
  const candidate = rows[0]?.candidate
  const problems = rows.flatMap((row) => rowProblems(row, candidate).map((problem) => `Row ${row.row}: ${problem}`))
  if (problems.length) throw new Error(problems.join('\n'))

  const trials = rows.map(toTrial)
  const repeats = repeatProblems(trials)
  if (repeats.length) throw new Error(repeats.join('\n'))
  return trials
}
