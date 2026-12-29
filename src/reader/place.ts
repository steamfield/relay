/** The part of a reading position kept by the browser, outside the player's checkpoint. */
import { rowOf } from '../player/gantt-rows.js'
import { plannedLink, sameLinkIn } from './planned.js'

/** Copies the open sections and locates the focused control in a new copy of the same source. */
export function copyPlace(before: HTMLElement, after: HTMLElement, focused: Element | null): Element | null {
  const sections = after.querySelectorAll<HTMLDetailsElement>('.relay-section')
  before.querySelectorAll<HTMLDetailsElement>('.relay-section').forEach((section, index) => {
    sections[index].open = section.open
  })
  // The flowchart's controls load after this copy takes its place.
  const previous = before.querySelector<HTMLElement>('.relay-map[data-tracing]')
  const map = after.querySelector<HTMLElement>('figure:not([data-relay-away]) .relay-map')
  if (previous && map) {
    if (previous.dataset.trace) map.dataset.trace = previous.dataset.trace
    if (previous.dataset.hop) map.dataset.hop = previous.dataset.hop
    if (focused === previous) return map
    const panel = focused?.closest('.relay-trace')
    if (focused && panel && before.contains(panel)) {
      map.dataset.traceFocus = String([...panel.querySelectorAll('strong,button')].indexOf(focused))
      return map
    }
  }
  if (!(focused instanceof HTMLElement) || !before.contains(focused)) return focused
  if (focused.closest('.relay-visit')) return null
  const planned = plannedLink(focused)
  if (planned) return sameLinkIn(after, planned)
  if (focused.dataset.task) {
    const where = focused.closest('figcaption') ? 'figcaption a' : '.relay-row'
    const task = CSS.escape(focused.dataset.task)
    return after.querySelector(`figure:not([data-relay-away]) ${where}[data-task="${task}"]`)
  }
  // Controls of the same kind occur in source order, even when a task gains or loses its link.
  const selector = focused.localName + [...focused.classList].map((name) => '.' + CSS.escape(name)).join('')
  const index = [...before.querySelectorAll(selector)].indexOf(focused)
  return after.querySelectorAll(selector).item(index)
}

/** Places a newly mounted row before focusing it. The resize observer runs a frame later. */
export function focusOn(control: HTMLElement) {
  if (control.matches('.relay-row')) {
    rowOf(control.closest('figure')!, { task: control.dataset.task!, from: 'drawing' })
  }
  control.focus({ preventScroll: true })
}
