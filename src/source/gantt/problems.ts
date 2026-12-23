/** What Relay says about dates and tasks it can't use: the message and the repair, at the place it's given. */
import type { Span } from '../../contract.js'
import type { DateFormat } from './date-format.js'

/**
 * A field that is neither a date in this format nor a length, or a date written in another format.
 * @param format - The author's own `dateFormat`, as text for the message and as a writer for the repair.
 * @throws A diagnostic, always.
 */
export function wrongDate(range: Span, found: string, format: { text: string } & Pick<DateFormat, 'write'>): never {
  throw new Error('not implemented')
}

/**
 * An ID that no task has.
 * @param ids - Every ID an author wrote. The repair names up to three, the closest first.
 * @throws A diagnostic, always.
 */
export function unknownTask(range: Span, id: string, ids: string[]): never {
  throw new Error('not implemented')
}
