/** Answers whether a day counts, from `excludes`, `includes` and `weekend`. */
import { readDay, startOfDay, writeDay } from '../../plan-dates.js'
import type { GanttModel } from '../mermaid/parse.js'
import type { DateFormat } from './date-format.js'

const weekdays = ['sunday', 'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday']
const recurring = (word: string) => word === 'weekends' || weekdays.includes(word)

/**
 * Reads the days that don't count. `includes` wins over `excludes`.
 *
 * @returns `isOff` for any time in the day, in milliseconds UTC, and the unrecognized entries in each list.
 */
export function daysOff(
  settings: Pick<GanttModel, 'excludes' | 'includes' | 'weekend'>,
  format: DateFormat,
): { isOff(day: number): boolean; unread: string[]; unreadIncludes: string[] } {
  const excludes = new Set(settings.excludes)
  const includes = new Set(settings.includes)
  const hasDates = [...excludes, ...includes].some((word) => !recurring(word))
  const weekend = settings.weekend === 'friday' ? [5, 6] : [6, 0]
  const known = new Map<number, boolean>()

  function decide(day: number) {
    if (hasDates) {
      // A date without a year is off in every year.
      const dates = [writeDay(day), format.write(day)]
      if (dates.some((date) => includes.has(date))) return false
      if (dates.some((date) => excludes.has(date))) return true
    }
    const weekday = new Date(day).getUTCDay()
    return (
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
    unread: settings.excludes.filter((word) => !recurring(word) && !isDate(word)),
    unreadIncludes: settings.includes.filter((word) => recurring(word) || !isDate(word)),
  }
}
