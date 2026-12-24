/**
 * What a page loads for a Gantt chart. This file and the ones it imports take values only from modules the
 * bootstrap doesn't carry, or the bundler splits the first download. That is why `sessions` comes in as an argument.
 */
import type { PlanData } from '../contract.js'
import { readPlan } from '../payload/plan-data.js'
import { arrive } from './gantt-arrive.js'
import { leadsTo } from './gantt-lead.js'
import { listen } from './gantt-planned.js'
import { watch } from './gantt-return.js'
import { rowOf, rows } from './gantt-rows.js'
import { today } from './gantt-today.js'
import { planOf, type Departure } from './gantt-visit.js'
import type { sessions as Sessions, Still } from './playable.js'

function dataOf(figure: HTMLElement): PlanData | undefined {
  const read = readPlan(figure.querySelector(':scope > [data-relay-plan]')?.textContent ?? '')
  return read.ok ? read.value : undefined
}

/** The elements around both, the closest first. */
function around(figure: Element, target: Element): Element[] {
  const found: Element[] = []
  for (let element = figure.parentElement; element; element = element.parentElement)
    if (element.contains(target)) found.push(element)
  return found
}

/** A task's own link. A plan can be changed by another plan too, and what is planned for it is a way out of it. */
const ownLink = 'a[data-task][data-relay-to]:not(.relay-planned *, .relay-planned-rest *)'

/** Reads which task a click followed, or gives nothing when the click is the browser's. */
function followed(event: MouseEvent, figure: HTMLElement, path: string): Departure | undefined {
  if (event.defaultPrevented || event.button || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return
  const link = (event.target as Element).closest(ownLink)
  const target = link && document.getElementById(leadsTo(link) ?? '')
  if (!link || !target) return
  const task = link.getAttribute('data-task')!
  const from = link.closest('.relay-map') ? 'drawing' : 'text'
  // Measured on what gets the focus on the way back, so the task returns to the same height.
  const left = rowOf(figure, { task, from }) ?? link
  return {
    figure,
    around: around(figure, target),
    path,
    task,
    from,
    top: left.getBoundingClientRect().top,
  }
}

/** Makes the tasks of a plan lead to what they change, and draws today's line. Without readable data it does nothing. */
function mountPlan(figure: HTMLElement, sessions: typeof Sessions): () => void {
  const data = dataOf(figure)
  if (!data) return () => {}
  function follow(event: MouseEvent) {
    const departure = followed(event, figure, data!.path)
    if (departure && arrive(departure, data!, sessions)) event.preventDefault()
  }
  const stops = [
    rows(figure, data),
    today(figure, data),
    watch(sessions, (departure) => {
      const plan = planOf(departure)
      const now = plan && dataOf(plan)
      if (now) arrive({ ...departure, figure: plan }, now, sessions, true)
    }),
  ]
  figure.addEventListener('click', follow)
  return () => {
    figure.removeEventListener('click', follow)
    for (const stop of stops) stop()
  }
}

/** Starts what a page needs once for its plans, and gives what each plan needs when it's shown. */
export function gantt(sessions: typeof Sessions): Still {
  listen(sessions)
  return (figure) => mountPlan(figure, sessions)
}
