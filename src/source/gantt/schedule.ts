/** Works out when each task starts and ends, as Mermaid does, but in UTC and without a guess. */
import type { Span } from '../../contract.js'
import { dayLength, readDay, startOfDay, startOfMonth } from '../../plan-dates.js'
import type { GanttModel } from '../mermaid/parse.js'
import type { DateFormat } from './date-format.js'
import { daysOff } from './days-off.js'
import {
  circle, endsTooEarly, neverEnds, noStart, tooLong, unknownTask, wrongDate, wrongStart,
} from './problems.js'

/** One task, in milliseconds UTC. */
export interface Times {
  from: number
  /** The moment it's over, without the days off it ends with. */
  to: number
  /** When a task that waits for it can start. */
  next: number
}

/** Where each field of each task is, for the messages. */
export interface Places {
  id(task: number): Span
  field(task: number, field: 'start' | 'end'): Span
  /** One of the IDs after `after` or `until`. */
  word(task: number, field: 'start' | 'end', id: string): Span
  data(task: number): Span
  format: Span
}

type Ends = Pick<Times, 'to' | 'next'>

/** A chart while its tasks are being scheduled. A start or an end that is known has its place in the list. */
interface Chart {
  model: GanttModel
  places: Places
  format: DateFormat & { text: string }
  isOff(day: number): boolean
  /** The task that each ID means. */
  ids: Map<string, number>
  starts: number[]
  ends: Ends[]
  /** The starts and ends being worked out, each for the one before it. */
  waiting: { known: unknown[]; task: number }[]
}

const mostDaysOff = 10_000
const mostMonths = 1200
/** The last start of a year that is written with four digits. */
const lastYear = Date.UTC(9999, 0)
const lengths: Record<string, number> = {
  ms: 1, s: 1000, m: 60_000, h: 3_600_000, d: dayLength, w: 7 * dayLength,
}

/** Adds whole months, and takes the last day of a month that is too short. */
function addMonths(time: number, months: number) {
  const sameDay = startOfMonth(time, months) + time - startOfMonth(time)
  const lastDay = startOfMonth(time, months + 1) - dayLength + time - startOfDay(time)
  return Math.min(sameDay, lastDay)
}

/** Adds a length such as `1.5d`. Gives nothing for any other text, and a number that is no time for one too long. */
function addLength(time: number, length: string) {
  const [, digits, unit] = /^(\d+(?:\.\d+)?)(ms|[smhdwMy])$/.exec(length) ?? []
  if (!unit) return
  const amount = Number(digits)
  if (unit === 'M' || unit === 'y') return addMonths(time, Math.trunc(amount) * (unit === 'y' ? 12 : 1))
  const added = amount * lengths[unit]
  // The sum is cut to a whole millisecond, not the length: 1.15h is a hair under 69 minutes as a number.
  return Math.trunc(time + (unit === 'd' || unit === 'w' ? Math.round(added / dayLength) * dayLength : added))
}

/** An ID an author wrote. Mermaid makes one up for a task with fewer fields. */
const hasOwnId = ({ fields }: GanttModel['tasks'][number]) => fields.length === 3

/** Finds the task each ID means. One an author wrote wins over the same one made up by Mermaid. */
function tasksById({ tasks }: GanttModel) {
  const ids = new Map<string, number>()
  for (const [index, task] of tasks.entries()) if (hasOwnId(task) || !ids.has(task.id)) ids.set(task.id, index)
  return ids
}

/** The tasks a field names after `after` or `until`, or nothing when it says something else. */
function namedIn({ model, places, ids }: Chart, task: number, field: 'start' | 'end') {
  const pattern = field === 'start' ? /^after\s+(.+)/ : /^until\s+(.+)/
  const [, list] = pattern.exec(model.tasks[task][field] ?? '') ?? []
  return list?.split(/\s+/).map((id) => {
    const named = ids.get(id)
    if (named !== undefined) return named
    return unknownTask(places.word(task, field, id), id, model.tasks.filter(hasOwnId).map((own) => own.id))
  })
}

/** Works out a start or an end once. One that is needed again before it's known is in a circle. */
function once<T>({ model, places, waiting }: Chart, known: T[], task: number, find: () => T): T {
  if (task in known) return known[task]
  const again = waiting.findIndex((other) => other.known === known && other.task === task)
  if (again >= 0) {
    const first = Math.min(...waiting.slice(again).map((other) => other.task))
    circle(model.tasks[first].start === undefined ? places.data(first) : places.field(first, 'start'))
  }
  waiting.push({ known, task })
  known[task] = find()
  waiting.pop()
  return known[task]
}

const startOf = (chart: Chart, task: number) => once(chart, chart.starts, task, () => findStart(chart, task))
const endOf = (chart: Chart, task: number) => once(chart, chart.ends, task, () => findEnd(chart, task))

function findStart(chart: Chart, task: number): number {
  const { model, places, format } = chart
  const { start } = model.tasks[task]
  if (start === undefined) return task ? endOf(chart, task - 1).next : noStart(places.data(task), format)
  const earlier = namedIn(chart, task, 'start')
  if (earlier) return Math.max(...earlier.map((other) => endOf(chart, other).next))
  return format.read(start) ?? wrongStart(places.field(task, 'start'), start, format)
}

function findEnd(chart: Chart, task: number): Ends {
  const { model, places, format } = chart
  const { end } = model.tasks[task]
  const from = startOf(chart, task)
  const later = namedIn(chart, task, 'end')
  const date = later ? undefined : format.read(end)
  const written = date === undefined || !model.inclusiveEndDates ? date : date + dayLength
  const range = places.field(task, 'end')
  const next = later
    ? Math.min(...later.map((other) => startOf(chart, other)))
    : (written ?? addLength(from, end) ?? wrongDate(range, end, format))
  if (next < from) endsTooEarly(range)
  // Also true for a length of 400 digits, which gives no number.
  if (!(next <= addMonths(from, mostMonths))) tooLong(range)
  // Mermaid leaves an end alone when it's written like 2027-01-31, whatever the format.
  const fixed = date !== undefined && /^.{10}$/.test(end) && readDay(end) !== undefined
  return fixed ? { to: next, next } : passDaysOff(chart, from, next, range)
}

/** Moves an end by one day for each day off on the way, and for those it reaches by moving. */
function passDaysOff({ isOff }: Chart, from: number, end: number, range: Span): Ends {
  let next = end
  let to = end
  let passed = 0
  let off = false
  for (let day = from + dayLength; day <= next; day += dayLength) {
    // The days off just before the end aren't part of the task. Any others are.
    if (!off) to = next
    off = isOff(day)
    if (!off) continue
    if (++passed > mostDaysOff) neverEnds(range)
    next += dayLength
  }
  return { to, next }
}

/** Rounds what is drawn, but not `next`, so that two tasks of 12 hours make one day. */
function rounded({ from, to, next }: Times, times: boolean, milestone: boolean): Times {
  if (milestone) {
    const middle = (from + next) / 2
    const at = times ? middle : startOfDay(middle)
    return { from: at, to: at, next }
  }
  if (times) return { from, to, next }
  const [first, last] = [from, to].map((time) => Math.round(time / dayLength) * dayLength)
  return { from: first, to: last === first ? first + dayLength : last, next }
}

/**
 * Schedules every task, in the order of the source.
 * @throws A positioned diagnostic for a date, a length or an ID that says nothing certain.
 */
export function schedule(model: GanttModel, places: Places, format: DateFormat): Times[] {
  const chart: Chart = {
    model,
    places,
    format: { ...format, text: model.dateFormat.trim() || 'YYYY-MM-DD' },
    isOff: daysOff(model, format).isOff,
    ids: tasksById(model),
    starts: [],
    ends: [],
    waiting: [],
  }
  const plan = model.tasks.map(({ tags }, task) => {
    const times = { from: startOf(chart, task), ...endOf(chart, task) }
    return rounded(times, format.times, tags.includes('milestone'))
  })
  const first = plan.reduce((earliest, { from }) => Math.min(earliest, from), Infinity)
  const last = plan.reduce((latest, { to }, task) => (to > plan[latest].to ? task : latest), 0)
  if (plan.length && plan[last].to > Math.min(addMonths(first, mostMonths), lastYear))
    tooLong(places.field(last, 'end'))
  return plan
}
