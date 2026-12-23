/** What Relay says about dates and tasks it can't use: the message and the repair, at the place it's given. */
import type { Span } from '../../contract.js'
import { readDay } from '../../plan-dates.js'
import { fail } from '../syntax.mjs'
import type { DateFormat } from './date-format.js'

/** The author's own `dateFormat`, as text for the message and as a writer for the repair. */
type Written = { text: string } & Pick<DateFormat, 'write'>

/** The date a repair gives when the author's own can't be read. Its day can't be taken for a month. */
const exampleDay = Date.UTC(2027, 0, 31)

/**
 * A start that isn't a date in this format. A start can't be a length, so the message is always about the date.
 * @throws A diagnostic, always.
 */
export function wrongStart(range: Span, found: string, format: Written): never {
  const date = format.write(readDay(found) ?? exampleDay)
  fail('E_SYNTAX', range, 'This date isn’t written as ' + format.text + '.', 'Write it as ' + date + '.')
}

/**
 * A field that is neither a date in this format nor a length, or a date written in another format.
 * @param format - The author's own `dateFormat`, as text for the message and as a writer for the repair.
 * @throws A diagnostic, always.
 */
export function wrongDate(range: Span, found: string, format: Written): never {
  // Two numbers apart look like a date, unless the text opens with a length, as in `1d %% in 2027`.
  if (/\d\D+\d/.test(found) && !/^-?[\d.]+\s*(ms|[smhdwMy])\b/.test(found)) wrongStart(range, found, format)
  const example = format.write(exampleDay)
  fail('E_SYNTAX', range, 'This isn’t a date or a length of time.', 'Write an end like 5d, 2w or ' + example + '.')
}

/** How many letters to add, drop or change to get from one word to the other. */
function changesBetween(from: string, to: string) {
  let row = Array.from({ length: to.length + 1 }, (_, index) => index)
  for (const [line, letter] of [...from].entries()) {
    const next = [line + 1]
    for (let at = 0; at < to.length; at++)
      next.push(Math.min(row[at] + Number(letter !== to[at]), row[at + 1] + 1, next[at] + 1))
    row = next
  }
  return row[to.length]
}

/**
 * An ID that no task has.
 * @param ids - Every ID an author wrote. The repair names up to three, the closest first.
 * @throws A diagnostic, always.
 */
export function unknownTask(range: Span, id: string, ids: string[]): never {
  // Past half the letters nothing is close, and the order of the source says more.
  const distance = (other: string) => Math.min(changesBetween(id, other), id.length / 2)
  const closest = ids
    .map((other) => ({ other, far: distance(other) }))
    .sort((a, b) => a.far - b.far)
    .slice(0, 3)
    .map(({ other }) => other)
  const last = closest.pop()
  const choices = closest.length ? closest.join(', ') + ' or ' + last : last
  const repair = last
    ? 'Use the ID of a task in this chart: ' + choices + '.'
    : 'Give the task you mean an ID, such as Write the plan :write, 2027-01-04, 5d.'
  fail('E_REFERENCE', range, 'No task has the ID ' + id + '.', repair)
}

/** Tasks that wait for each other. @throws A diagnostic, always. */
export function circle(range: Span): never {
  fail('E_CONFLICT', range, 'These tasks wait for each other, so none can start.', 'Give one of them a date.')
}

/** A first task with only an end. @throws A diagnostic, always. */
export function noStart(range: Span, format: Pick<DateFormat, 'write'>): never {
  const date = format.write(Date.UTC(2027, 0, 4))
  fail('E_SYNTAX', range, 'The first task needs a start.', 'Write a date before the end: ' + date + ', 5d.')
}

/** An end before its start. @throws A diagnostic, always. */
export function endsTooEarly(range: Span): never {
  fail('E_CONFLICT', range, 'This task ends before it starts.', 'Change its start or its end.')
}

/** A task with no day left to end on. @throws A diagnostic, always. */
export function neverEnds(range: Span): never {
  fail('E_CONFLICT', range, 'Every day is excluded, so this task never ends.', 'Leave a day out of excludes.')
}

/** An end too far from the first start. @throws A diagnostic, always. */
export function tooLong(range: Span): never {
  fail('E_LIMIT', range, 'A plan can cover up to 100 years.', 'Check the year in this date.')
}
