/**
 * The dates in a Gantt chart as numbers: milliseconds in UTC, so no time zone and no clock change moves one.
 * It imports no value, because a page loads it with the chart's script.
 */
import type { Day, Plan, Task } from './contract.js'

/** One day, in milliseconds. Every day has the same length in UTC. */
export const dayLength = 86_400_000

const spelling = /^\d{4}-\d\d-\d\d(T\d\d:\d\d:\d\d\.\d{3})?$/

/** Reads a day or a moment. Gives nothing for a date that doesn't exist, or one that is spelled differently. */
export function readDay(day: Day): number | undefined {
  const moment = spelling.exec(day)
  if (!moment) return
  const time = Date.parse(moment[1] ? day + 'Z' : day)
  // JavaScript reads 30 February as 2 March.
  return !Number.isNaN(time) && writeDay(time, !!moment[1]) === day ? time : undefined
}

/**
 * Writes a time as a plan publishes it.
 *
 * @param time - From the year 0 to 9999. Later years take more digits, and then the text no longer sorts.
 * @param times - Whether the plan has times. Without them the time of day is dropped.
 */
export function writeDay(time: number, times = false): Day {
  return new Date(time).toISOString().slice(0, times ? 23 : 10)
}

/** Midnight of the day a time is in. */
export const startOfDay = (time: number) => Math.floor(time / dayLength) * dayLength

/**
 * Midnight at the start of the week a time is in.
 *
 * @param first - The day a week starts on, where 0 is Sunday. A plan leaves it out for Monday.
 */
export function startOfWeek(time: number, first = 1): number {
  const day = startOfDay(time)
  return day - ((new Date(day).getUTCDay() - first + 7) % 7) * dayLength
}

/** Midnight on the first day of a month: the one a time is in, or `later` months after it. */
export function startOfMonth(time: number, later = 0): number {
  const date = new Date(startOfDay(time))
  // `Date.UTC` would read the years 0 to 99 as 1900 to 1999.
  return date.setUTCMonth(date.getUTCMonth() + later, 1)
}

/** Adds whole months, and takes the last day of a month that is too short. */
export function addMonths(time: number, months: number) {
  const sameDay = startOfMonth(time, months) + time - startOfMonth(time)
  const lastDay = startOfMonth(time, months + 1) - dayLength + time - startOfDay(time)
  return Math.min(sameDay, lastDay)
}

/** The maximum span of a task or a whole plan, in calendar months. */
export const mostMonths = 1200

/** A plan covers at most a century and leaves room for the axis to end in a four-digit year. */
export function planLimit(first: number): number {
  return Math.min(addMonths(first, mostMonths), Date.UTC(9999, 0))
}

/**
 * The time some tasks cover together, from the first start to the last end. In whole days `to` is the day after
 * the last, also when a key date is last.
 */
export function spanOf(tasks: Pick<Task, 'from' | 'to'>[], { times }: Pick<Plan, 'times'>): { from: Day; to: Day } {
  const ends = tasks.map(({ from, to }) => (times || from !== to ? to : writeDay(readDay(to)! + dayLength)))
  return { from: tasks.map(({ from }) => from).sort()[0], to: ends.sort().at(-1)! }
}
