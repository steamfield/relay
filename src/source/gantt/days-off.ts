/** Answers whether a day counts, from `excludes`, `includes` and `weekend`. */
import { readDay, startOfDay, writeDay } from '../../plan-dates.js'
import type { GanttModel } from '../mermaid/parse.js'
import type { DateFormat } from './date-format.js'

const weekdays = ['sunday', 'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday']

/**
 * Reads the days that don't count. `includes` wins over `excludes`.
 *
 * @returns `isOff` for any time in the day, in milliseconds UTC. `unread` has the words in `excludes` that are no
 * day, weekday or date.
 */
export function daysOff(
  settings: Pick<GanttModel, 'excludes' | 'includes' | 'weekend'>,
  format: DateFormat,
): { isOff(day: number): boolean; unread: string[] } {
  const excludes = new Set(settings.excludes)
  const includes = new Set(settings.includes)
  const weekend = settings.weekend === 'friday' ? [5, 6] : [6, 0]
  const known = new Map<number, boolean>()

  function decide(day: number) {
    // Compared as text, so that under a format without a year a date is off in every year.
    const dates = [writeDay(day), format.write(day)]
    if (dates.some((date) => includes.has(date))) return false
    const weekday = new Date(day).getUTCDay()
    return (
      dates.some((date) => excludes.has(date)) ||
      excludes.has(weekdays[weekday]) ||
      (excludes.has('weekends') && weekend.includes(weekday))
    )
  }

  function isDate(word: string) {
    const time = format.read(word)
    return readDay(word) !== undefined || (time !== undefined && format.write(startOfDay(time)) === word)
  }

  return {
    isOff(time) {
      const day = startOfDay(time)
      const off = known.get(day) ?? decide(day)
      known.set(day, off)
      return off
    },
    unread: settings.excludes.filter((word) => ![...weekdays, 'weekends'].includes(word) && !isDate(word)),
  }
}
