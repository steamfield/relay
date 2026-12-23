/** Answers whether a day counts, from `excludes`, `includes` and `weekend`. */
import type { GanttModel } from '../mermaid/parse.js'
import type { DateFormat } from './date-format.js'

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
  throw new Error('not implemented')
}
