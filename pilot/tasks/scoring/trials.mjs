/** Checks results rows against the protocol and turns them into trials that can be scored. */
import { cohorts, exclusions, familiarities, outcomes, tasks } from './protocol.mjs'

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
  const variants = task.stories.includes(row.story) && task.variants?.[row.story]
  if (variants && !variants.includes(row.variant))
    problems.push(`unknown variant "${row.variant}" for ${row.story}. Use one of: ${oneOf(variants)}.`)
  if (task.variants && !familiarities.includes(row.familiarity))
    problems.push(`unknown familiarity "${row.familiarity}". Use one of: ${oneOf(familiarities)}.`)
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

/** A trial stopped before it began, because the wrong page was up, has no result to record. */
const neverRan = (row) =>
  row.excluded === 'unmatched' && ![row.outcome, row.seconds, row.rank_relay, row.rank_mermaid, row.rank_beautiful].some(Boolean)

function resultProblems(row, task) {
  if (neverRan(row)) return []
  return task.ranked ? rankProblems(row) : outcomeProblems(row, task)
}

function rowProblems(row, candidate) {
  const problems = identityProblems(row, candidate)
  if (row.seconds && !SECONDS.test(row.seconds)) problems.push(`seconds "${row.seconds}" is not a number, such as 31.5.`)
  if (!Object.hasOwn(tasks, row.task))
    return [...problems, `unknown task "${row.task}". Use one of: ${oneOf(Object.keys(tasks))}.`]
  const task = tasks[row.task]
  return [...problems, ...placementProblems(row, task), ...resultProblems(row, task)]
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

/** Finds readers who met a variant twice, or whose tools were shown at different widths within a story. */
function matchingProblems(trials) {
  const problems = []
  const variantRows = new Map()
  const widths = new Map()
  for (const trial of trials.filter(({ task }) => tasks[task].variants)) {
    const reader = `${trial.participant} ${trial.story}`
    const seen = variantRows.get(`${reader} ${trial.variant}`)
    if (!seen) variantRows.set(`${reader} ${trial.variant}`, trial)
    if (trial.excluded) continue

    if (seen && seen.method !== trial.method)
      problems.push(`Row ${trial.row}: ${trial.participant} already saw ${trial.variant} in row ${seen.row}. Give each tool a different variant.`)
    const first = widths.get(reader)
    if (first && first.width !== trial.width)
      problems.push(`Row ${trial.row}: width ${trial.width} differs from ${first.width} in row ${first.row}. Use one width for all of ${trial.participant}'s ${trial.story} trials.`)
    else widths.set(reader, trial)
  }
  return problems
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

/** Finds trials excused as a replacement's preparation when they are not that. */
function prerequisiteProblems(trials) {
  const scored = trials.filter(({ cohort }) => cohort !== 'rehearsal')
  const countedBefore = ({ row, task, story }) =>
    scored.filter((trial) => trial.row < row && trial.task === task && trial.story === story && !trial.excluded).length
  return scored
    .filter(({ excluded }) => excluded === 'prerequisite')
    .flatMap((trial) => {
      const { row, task, story } = trial
      if (!tasks[task].precedes) return [`Row ${row}: ${task} never comes before another task, so it cannot be a prerequisite.`]
      if (countedBefore(trial) < tasks[task].people)
        return [`Row ${row}: ${task} ${story} did not have ${tasks[task].people} counted trials yet. Count this one instead of marking it prerequisite.`]
      return []
    })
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
  const repeats = [...repeatProblems(trials), ...matchingProblems(trials), ...prerequisiteProblems(trials)]
  if (repeats.length) throw new Error(repeats.join('\n'))
  return trials
}
