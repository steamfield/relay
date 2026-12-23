/** Decides where a plan starts and ends, and which dates go along the top. */
import type { Day, Plan, PlanGeometry } from '../contract.js'
import { dayLength, readDay, spanOf, startOfDay, startOfMonth, startOfWeek, writeDay } from '../plan-dates.js'
import { dateWords, monthName } from '../plan-words.js'
import { rowWidth } from './type.mjs'

/** The time both drawings cover. */
export interface Axis {
  first: Day
  /** The day after the last one drawn. */
  last: Day
}

/** How wide the strips are on a phone, which decides the axis for every width. */
const phoneStrip = 296
/** The least room from one date to the next. */
const leastStep = 64
/** Measuring adds 1 px to every text, so without it two dates still don't touch. */
const guard = 1
/** Closer than this, two dates read as one. */
const betweenDates = 8

/** About how long each unit is, in milliseconds. */
const lengths = {
  millisecond: 1,
  second: 1000,
  minute: 60_000,
  hour: 3_600_000,
  day: dayLength,
  week: 7 * dayLength,
  month: 30 * dayLength,
  year: 365 * dayLength,
}
type Unit = keyof typeof lengths
/** From one date along the top to the next. `length` is about how long that is. */
interface Step {
  unit: Unit
  count: number
  length: number
}

const counts: [Unit, number[]][] = [
  ['millisecond', [1, 2, 5, 10, 20, 50, 100, 200, 500]],
  ['second', [1, 5, 15, 30]],
  ['minute', [1, 5, 15, 30]],
  ['hour', [1, 3, 6, 12]],
  ['day', [1]],
  ['week', [1, 2]],
  ['month', [1, 2, 3, 6]],
  ['year', [1, 2, 5, 10, 20, 50]],
]
const steps: Step[] = counts.flatMap(([unit, each]) =>
  each.map((count) => ({ unit, count, length: count * lengths[unit] })))

/** What a plan with times starts and ends with a whole one of, by the unit of its dates. */
const roundedTo: Partial<Record<Unit, number>> = {
  millisecond: lengths.second,
  second: lengths.minute,
  minute: lengths.hour,
  hour: lengths.hour,
}

/** Whether a date can be said in this unit. A plan never says a time, a date or a year its author didn't write. */
function canSay({ times, without }: Plan, { unit, length }: Step) {
  if (!times && length < dayLength) return false
  if (without === 'date') return length < dayLength
  return without !== 'year' || unit !== 'year'
}

/** The smallest step with enough room for a date, when this much time is spread over this width. */
function stepFor(plan: Plan, time: number, width: number): Step {
  const usable = steps.filter((step) => canSay(plan, step))
  return usable.find(({ length }) => (length * width) / time >= leastStep) ?? usable.at(-1)!
}

/** Finds the whole weeks or months around the tasks and markers, from what fits along the top of a phone. */
export function axisOf(plan: Plan): Axis {
  const markers = (plan.markers ?? []).map(({ at }) => ({ from: at, to: at }))
  const span = spanOf([...plan.tasks, ...markers], plan)
  const [start, end] = [readDay(span.from)!, readDay(span.to)!]
  if (plan.times) return wholeUnits(plan, start, end)

  const lastDay = end - dayLength
  const weeks = [startOfWeek(start, plan.week), startOfWeek(lastDay, plan.week) + lengths.week]
  const { length } = stepFor(plan, weeks[1] - weeks[0], phoneStrip)
  const [first, last] = length <= 2 * lengths.week ? weeks : [startOfMonth(start), startOfMonth(lastDay, 1)]
  return { first: writeDay(first), last: writeDay(last) }
}

/** Finds the whole hours or days around a plan with times, or shorter units when it takes only minutes. */
function wholeUnits(plan: Plan, start: number, end: number): Axis {
  // A single moment has no length to go by, so it gets the hour it's in.
  const { unit } = stepFor(plan, end - start || lengths.hour, phoneStrip)
  const whole = roundedTo[unit] ?? dayLength
  const first = Math.floor(start / whole) * whole
  const last = Math.max(Math.ceil(end / whole) * whole, first + whole)
  return { first: writeDay(first, true), last: writeDay(last, true) }
}

/** Spreads the days evenly between two edges. Gives the place of a time, in pixels that aren't rounded. */
export function scaleOf({ first, last }: Axis, left: number, right: number): (time: number) => number {
  const start = readDay(first)!
  return (time) => left + ((time - start) / (readDay(last)! - start)) * (right - left)
}

/** The time a key date or a marker stands at: its moment, or the middle of its day in a plan of whole days. */
export const middleOf = (day: Day): number => readDay(day)! + (day.includes('T') ? 0 : dayLength / 2)

/** The first of January at or after a time, in a year that can be divided by `count`. */
function startOfYears(time: number, count: number): number {
  let year = startOfMonth(time, -new Date(time).getUTCMonth())
  while (year < time || new Date(year).getUTCFullYear() % count) year = startOfMonth(year, 12)
  return year
}

/** The first date at or after the start of the axis. */
function firstDate({ unit, count, length }: Step, start: number, week?: number): number {
  if (unit === 'year') return startOfYears(start, count)
  if (unit === 'month') return startOfMonth(start) === start ? start : startOfMonth(start, 1)
  if (unit !== 'week') return Math.ceil(start / length) * length
  const monday = startOfWeek(start, week)
  return monday === start ? start : monday + lengths.week
}

function nextDate({ unit, count, length }: Step, time: number): number {
  if (unit === 'year') return startOfMonth(time, 12 * count)
  return unit === 'month' ? startOfMonth(time, count) : time + length
}

/** "4 Jan", "Mar", "1950" or "09:30", with what the date before it, if any, doesn't already say. */
function labelOf(plan: Plan, { unit, length }: Step, time: number, before?: number): string {
  const date = new Date(time)
  const year = date.getUTCFullYear()
  if (unit === 'year') return String(year)
  const saysYear = !plan.without && (before === undefined || new Date(before).getUTCFullYear() !== year)
  const month = monthName(date.getUTCMonth(), true) + (saysYear ? ' ' + year : '')
  if (unit === 'month') return month
  const day = date.getUTCDate() + ' ' + month
  if (length >= dayLength) return day

  const moment = writeDay(time, true)
  const clock = dateWords({ from: moment, to: moment }, { times: true, without: 'date', tasks: [] })
  const sameDay = before !== undefined && startOfDay(before) === startOfDay(time)
  if (plan.without === 'date' || sameDay) return clock
  return time === startOfDay(time) ? day : day + ', ' + clock
}

/** Every date of one step that fits between the edges, and whether the ones left out were only too close. */
function datesOf(plan: Plan, axis: Axis, step: Step, left: number, right: number) {
  const [start, end] = [readDay(axis.first)!, readDay(axis.last)!]
  const place = scaleOf(axis, left, right)
  const dates: PlanGeometry['dates'] = []
  let crowded = false
  let before: number | undefined
  let free = left
  for (let time = firstDate(step, start, plan.week); time < end; time = nextDate(step, time)) {
    const x = Math.round(place(time))
    const label = labelOf(plan, step, time, before)
    const labelEnd = x + rowWidth(label) - guard
    if (x < free) crowded = true
    if (x < free || labelEnd > right) continue
    dates.push({ x, label })
    before = time
    free = labelEnd + betweenDates
  }
  return { dates, crowded }
}
/** Picks the dates along the top. They stand further apart when one with its year comes too close to the next. */
export function datesAlong(plan: Plan, axis: Axis, left: number, right: number): PlanGeometry['dates'] {
  const start = readDay(axis.first)!
  const step = stepFor(plan, readDay(axis.last)! - start, right - left)
  const { dates, crowded } = datesOf(plan, axis, step, left, right)
  const wider = crowded && steps.find((next) => next.length > step.length && canSay(plan, next))
  const spread = wider ? datesOf(plan, axis, wider, left, right) : undefined
  if (spread && !spread.crowded && spread.dates.length > 1) return spread.dates
  // A few days can have no Monday with room for its date. The first day then says when the chart starts.
  return dates.length ? dates : [{ x: left, label: labelOf(plan, step, start) }]
}
