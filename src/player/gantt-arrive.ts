/** Takes a reader from a task to the system it changes. */
import type { PlanData } from '../contract.js'
import { leadsTo } from './gantt-lead.js'
import { leave } from './gantt-return.js'
import { tags } from './gantt-tags.js'
import { start, type Departure, type Visit } from './gantt-visit.js'
import type { sessions as Sessions } from './playable.js'

/** The views to open one after the other, so the way out of the last one leads up through the others. */
function wayTo(view: string, open: string): string[] {
  const names = view.split('.')
  const chain = names.map((_, i) => names.slice(0, i + 1).join('.'))
  const shared = chain.findLastIndex((path) => open === path || open.startsWith(path + '.'))
  return chain.slice(Math.max(0, shared))
}

/**
 * Opens the view a task leads to and starts a visit there.
 *
 * @param again - For the browser's Forward, which already has an entry.
 * @returns False when nothing on the page can open it, so the browser should follow the plain link.
 */
export function arrive(departure: Departure, data: PlanData, sessions: typeof Sessions, again = false): boolean {
  const task = data.tasks.find(({ id }) => id === departure.task)
  const link = departure.figure.querySelector(`a[data-task="${CSS.escape(departure.task)}"][href]`)
  const target = link && document.getElementById(leadsTo(link)!)
  const root = target?.closest<HTMLElement>('[data-relay-root]')
  const session = root && sessions.get(root)
  if (!task || !session) return false
  // Lane 3a: the line, the story, the whole map on a phone, the focus and the scroll.
  if (!wayTo(task.view, session.current()).every((path) => session.open(path).ok)) return true
  const visit: Visit = { departure, task, title: data.title, root }
  let untag: (() => void) | undefined
  start(visit, () => untag?.())
  untag = tags(visit)
  if (!again) leave(departure)
  return true
}
