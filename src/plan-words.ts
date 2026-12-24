/**
 * The words Relay adds to a Gantt chart, the same ones for measuring, drawing and describing it.
 * It imports values only from `plan-dates.ts`, because a page loads both with the chart's script.
 */
import type { Changes, Day, Plan, Task } from './contract.js'
import { dayLength, readDay, spanOf } from './plan-dates.js'

/** What each kind of mark means, in the legend and after a task's dates. */
export const markWords = {
  done: 'done',
  active: 'under way',
  later: 'not started',
  critical: 'critical',
  milestone: 'key date',
  off: 'days off',
}

const months = ('January February March April May June July August September October November December').split(' ')
const shortMonths = 'Jan Feb Mar Apr May June July Aug Sept Oct Nov Dec'.split(' ')
/** The name of a month, where 0 is January. The short one is for the dates of a wide drawing. */
export const monthName = (month: number, short = false) => (short ? shortMonths : months)[month]

/**
 * Joins names the way a sentence does: "Payments, Orders and Email". This is `joined` of `sentences.ts` once more,
 * because sharing it would give the page another file to load, and a plan has no bytes left for one.
 */
export const joined = (names: string[]) =>
  names.length > 1 ? names.slice(0, -1).join(', ') + ' and ' + names.at(-1) : names.join()

/** "09:30", with seconds only when there are any. */
function clock(time: number) {
  const text = new Date(time).toISOString().slice(11, 23)
  return text.endsWith(':00.000') ? text.slice(0, 5) : text.replace('.000', '')
}

export interface DateStyle {
  /** For the narrow column of a wide drawing: "11 to 22 Jan". */
  short?: boolean
  /** Say the year even when it's the one the plan starts in. */
  year?: boolean
}

/**
 * Says when something is: "11 to 22 January", "28 January to 3 February", or "11 January, 09:00 to 17:00".
 * A year is said when it isn't the one the plan starts in. What the author's dates don't have is never said.
 */
export function dateWords(
  { from, to }: { from: Day; to: Day },
  plan: Pick<Plan, 'times' | 'without' | 'tasks'>,
  { short, year }: DateStyle = {},
): string {
  const start = readDay(from)!
  const end = plan.times || from === to ? readDay(to)! : readDay(to)! - dayLength
  if (plan.without === 'date') return start === end ? clock(start) : clock(start) + ' to ' + clock(end)

  const [a, b] = [start, end].map((time) => new Date(time))
  const years = [a, b].map((date) => date.getUTCFullYear())
  const otherYear = years[0] !== years[1]
  const saysYear = !plan.without && (year || years[1] !== firstYear(plan))
  const month = (date: Date) => ' ' + monthName(date.getUTCMonth(), short)
  const whole = (date: Date) => date.getUTCDate() + month(date) + (saysYear ? ' ' + date.getUTCFullYear() : '')

  const oneDay = from.slice(0, 10) === new Date(end).toISOString().slice(0, 10)
  if (plan.times) {
    if (oneDay) return whole(a) + ', ' + clock(start) + (start === end ? '' : ' to ' + clock(end))
    return `${whole(a)}, ${clock(start)} to ${whole(b)}, ${clock(end)}`
  }
  if (oneDay) return whole(b)
  if (otherYear) return whole(a) + ' to ' + whole(b)
  return a.getUTCDate() + (month(a) === month(b) ? '' : month(a)) + ' to ' + whole(b)
}

const firstYear = ({ tasks }: Pick<Plan, 'tasks'>) =>
  Number(tasks.reduce((first, { from }) => (from < first ? from : first), tasks[0].from).slice(0, 4))

/** Says what a task that hasn't started waits for: "after Show delivery dates". */
export const waitingWords = (names: string[]) => 'after ' + joined(names)

/** "Changes Payments and Card provider", "Changes Paid and Refunded in Orders", or "Changes Online shop". */
export function changesWords({ parts, place }: Pick<Changes, 'parts' | 'place'>): string {
  if (!parts.length) return 'Changes ' + place
  return 'Changes ' + joined(parts.map(({ name }) => name)) + (place ? ' in ' + place : '')
}

/**
 * Says the same with the part each deeper path is in: "Changes Retries, inside Payments, and Orders". The drawings
 * name only the parts that get a tag, so this is for the text version.
 */
export function changesInFull(changes: Changes): string {
  const { view, parts, place, paths } = changes
  // The IDs below the view. A dot in an ID is escaped in a path.
  const below = paths.map(({ path, name }) => ({ name, ids: path.slice(view.length + 1).split('.') }))
  if (!below.some(({ ids }) => ids.length > 1)) return changesWords(changes)

  const said = parts.flatMap((part) => {
    const own = below.filter(({ ids }) => decodeURIComponent(ids[0]) === part.id)
    const deeper = own.filter(({ ids }) => ids.length > 1).map(({ name }) => name)
    return [
      ...(deeper.length < own.length ? [part.name] : []),
      ...(deeper.length ? [joined(deeper) + ', inside ' + part.name] : []),
    ]
  })
  // The comma before "and" keeps a name after "inside" apart from the next one.
  const list = said.length > 1 ? said.slice(0, -1).join(', ') + ', and ' + said.at(-1) : said.join()
  return 'Changes ' + list + (place ? ' in ' + place : '')
}

/** Sums a section up: "5 tasks, all done, 4 January to 22 February". */
export function sectionWords(tasks: Task[], plan: Plan): string {
  const done = tasks.every(({ status }) => status === 'done')
  const count = tasks.length + (tasks.length === 1 ? ' task' : ' tasks')
  const allDone = done ? (tasks.length === 1 ? ', done' : ', all done') : ''
  return `${count}${allDone}, ${dateWords(spanOf(tasks, plan), plan)}`
}
