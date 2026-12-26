/** Says which tasks of a plan will change a view: a line under its drawing, and the rest in the text version. */
import type { Planned } from '../contract.js'
import { joined } from '../plan-words.js'
import { taskLink } from './gantt-links.js'
import { escape } from './text.js'

/** How many tasks the line names. More would push the caption off the screen. */
export const plannedShown = 3

/** Keeps a name from an author in one piece, so a right to left one doesn't pull the English around it along. */
const named = (name: string) => `<bdi>${escape(name)}</bdi>`

/** Links to a task in its plan. When the plan isn't on the page, only the words are left. */
function toTask({ task, plan, figureId }: Planned, markup: string): string {
  const addresses = new Map(figureId === undefined ? [] : [[task, { to: plan, href: '#' + figureId }]])
  return taskLink(addresses, task, markup) ?? markup
}

/** "Planned: Refunds in one click, 1 to 5 February", or "Under way for Card provider: …". */
function sentence(planned: Planned): string {
  const { name, when, status, parts } = planned
  const lead = (status === 'active' ? 'Under way' : 'Planned') + (parts ? ' for ' + joined(parts.map(named)) : '')
  return `${lead}: ${toTask(planned, named(name))}, <span>${escape(when)}</span>`
}

/** "and 4 more in Checkout rebuild". Each plan has its own count, which leads to the first task it stands for. */
function counts(left: Planned[]): string {
  // Two plans can have the same title, so only the path tells them apart.
  const plans = [...Map.groupBy(left, ({ plan }) => plan).values()]
  const links = plans.map((tasks) => {
    const [first] = tasks
    return toTask(first, `${tasks.length} more in ${first.title ? named(first.title) : 'the plan'}`)
  })
  return 'and ' + joined(links)
}

/**
 * Writes the line between the map and the caption, or nothing for a view that no task changes.
 * @param planned - In the order of their dates.
 */
export function plannedLine(planned: Planned[] = []): string {
  if (!planned.length) return ''
  const left = planned.slice(plannedShown)
  const lines = [...planned.slice(0, plannedShown).map(sentence), ...(left.length ? [counts(left)] : [])]
  return `<div class="relay-planned">${lines.map((line) => `<p>${line}</p>`).join('')}</div>`
}

/** Writes the tasks the line only counts, for the text version, or nothing when the line names them all. */
export function plannedRest(planned: Planned[] = []): string {
  const left = planned.slice(plannedShown)
  if (!left.length) return ''
  return `<ul class="relay-planned-rest">${left.map((task) => `<li>${sentence(task)}</li>`).join('')}</ul>`
}
