/** Works out when each task starts and ends, as Mermaid does, but in UTC and without a guess. */
import type { Span } from '../../contract.js'
import type { GanttModel } from '../mermaid/parse.js'
import type { DateFormat } from './date-format.js'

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

/**
 * Schedules every task, in the order of the source.
 * @throws A positioned diagnostic for a date, a length or an ID that says nothing certain.
 */
export function schedule(model: GanttModel, places: Places, format: DateFormat): Times[] {
  throw new Error('not implemented')
}
