/** Takes a reader from a task to the system it changes. */
import type { PlanData } from '../contract.js'
import { leadsTo } from './gantt-lead.js'
import { line } from './gantt-line.js'
import { back, leave } from './gantt-return.js'
import { openMap, partIn } from './gantt-shown.js'
import { tags } from './gantt-tags.js'
import { end, planOf, start, type Departure, type Visit } from './gantt-visit.js'
import type { sessions as Sessions } from './playable.js'

type Session = NonNullable<ReturnType<typeof Sessions.get>>

/** The views to open one after the other, so the way out of the last one leads up through the others. */
function wayTo(view: string, open: string): string[] {
  const names = view.split('.')
  const chain = names.map((_, i) => names.slice(0, i + 1).join('.'))
  const shared = chain.findLastIndex((path) => open === path || open.startsWith(path + '.'))
  return chain.slice(Math.max(0, shared))
}

/**
 * Opens a view with its whole map in sight, where a phone would show only the current step.
 *
 * @returns Whether the view could be drawn. If not, the explorer has said why.
 */
function openWhole(root: HTMLElement, session: Session, view: string): boolean {
  function uncrop() {
    if (root.dataset.relayPath === view)
      root.querySelector<HTMLElement>(
        ':scope > figure:not([data-relay-away]) .relay-scope[aria-pressed=false]:not([hidden])',
      )?.click()
  }
  // At the first drawing, so the zoom ends on the whole map. A press after that would cut the zoom off.
  root.addEventListener('relay-draw', uncrop, true)
  const opened = wayTo(view, session.current()).every((path) => session.open(path).ok)
  root.removeEventListener('relay-draw', uncrop, true)
  // A view that was open already isn't drawn again.
  if (opened) uncrop()
  return opened
}

/** Scrolls smoothly, or at once for a reader who asked for less motion. */
export function scrollTo(element: Element, block: ScrollLogicalPosition) {
  const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches
  element.scrollIntoView({ block, inline: 'center', behavior: reduced ? 'instant' : 'smooth' })
}

/** The name of a group, which is at its top, or the whole of any other part. */
const headingOf = (part: Element) => part.closest('[data-group]')?.querySelector('text') ?? part

/** The button the explorer keeps over the heading of a part that opens. */
function openerOf(map: HTMLElement, heading: Element) {
  const { left, width, top, height } = heading.getBoundingClientRect()
  return [...map.querySelectorAll<HTMLElement>('.relay-enter:not([hidden])')].find((button) => {
    const box = button.getBoundingClientRect()
    const isCentered = Math.abs(box.top + box.height / 2 - top - height / 2) < 1
    return isCentered && Math.abs(box.left - left) < 1 && Math.abs(box.width - width) < 1
  })
}

/** Brings a part the task changes into the middle, also when the reader has moved on to another view. */
function showPart({ root, task }: Visit, session: Session, id: string) {
  if (!openWhole(root, session, task.view)) return
  const map = openMap(root)
  const part = partIn(map, id)
  if (!part) return
  const heading = headingOf(part)
  openerOf(map, heading)?.focus({ preventScroll: true })
  // The middle of a group taller than the window would push its name out of sight.
  const isTall = part.getBoundingClientRect().height > innerHeight
  scrollTo(isTall ? heading : part, 'center')
}

/**
 * Opens the view a task leads to and starts a visit there.
 *
 * @param again - For the browser's Forward, which already has an entry.
 * @returns False when nothing on the page can open it or lead back, so the browser should follow the plain link.
 */
export function arrive(departure: Departure, data: PlanData, sessions: typeof Sessions, again = false): boolean {
  const task = data.tasks.find(({ id }) => id === departure.task)
  const link = departure.figure.querySelector(`a[data-task="${CSS.escape(departure.task)}"][href]`)
  const target = link && document.getElementById(leadsTo(link)!)
  const root = target?.closest<HTMLElement>('[data-relay-root]')
  const session = root && sessions.get(root)
  // A plan that was mounted without an explorer can't hold a visit.
  if (!task || !session || !planOf(departure)) return false

  const visit: Visit = { departure, task, title: data.title, root }
  const explanation = line(visit, back, (part) => showPart(visit, session, part))
  // The line of the last visit can be in this root. The new one goes in first, because a zoom measures the root.
  end()
  root.prepend(explanation)
  if (!openWhole(root, session, task.view)) {
    explanation.remove()
    return true
  }
  session.player()?.pause()

  let untag: (() => void) | undefined
  start(visit, () => {
    untag?.()
    explanation.remove()
  })
  untag = tags(visit)
  if (!again) leave(departure)
  explanation.focus({ preventScroll: true })
  scrollTo(explanation, 'start')
  return true
}
