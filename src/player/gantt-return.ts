/** The way back to a task: the button, and one entry in the browser's history for each jump. */
import type { sessions as Sessions } from './playable.js'
import { leadsTo } from './gantt-lead.js'
import { rowOf } from './gantt-rows.js'
import { current, end, planOf, type Departure } from './gantt-visit.js'

const page = Math.random().toString(36)
// Entry zero precedes the first jump. Each jump takes the reader from its index to the next entry.
const jumps: Departure[] = []
let at = 0
let returning = false
let restoration: ScrollRestoration | undefined
let sessions: typeof Sessions

function numberOfEntry(): number | undefined {
  const mark = history.state?.relay
  if (mark?.page === page && Number.isInteger(mark.visit) && mark.visit >= 0 && mark.visit <= jumps.length)
    return mark.visit
}

function restore() {
  if (restoration) history.scrollRestoration = restoration
  restoration = undefined
}

/** Adds the entry for a jump, with the same address. */
export function leave(departure: Departure) {
  const state = history.state
  if (typeof state !== 'object' || departure.figure.closest('[data-relay-history="off"]')) return
  // The browser restores the destination's scroll after popstate. Both entries need our scroll instead.
  restoration ??= history.scrollRestoration
  history.scrollRestoration = 'manual'
  const from = numberOfEntry()
  if (from === undefined) history.replaceState({ ...state, relay: { page, visit: at } }, '')
  else at = from
  history.pushState({ ...state, relay: { page, visit: at + 1 } }, '')
  jumps.length = at
  at = jumps.push(departure)
}

function returnTo(departure: Departure) {
  end()
  const figure = planOf(departure)
  const root = figure?.closest<HTMLElement>('[data-relay-root]')
  if (!figure || !root || !sessions.get(root)?.open(departure.path).ok) return
  const row = rowOf(figure, departure)
  if (!row || !document.getElementById(leadsTo(row)!)?.closest('[data-relay-active]')) return
  row.focus({ preventScroll: true })
  scrollBy({ top: row.getBoundingClientRect().top - departure.top, behavior: 'instant' })
  // The window may have reached its limit while the article itself still needs to scroll.
  row.scrollIntoView({ block: 'nearest', behavior: 'instant' })
}

/** Returns from the visit under way, for the button in the line. */
export function back() {
  const departure = current()?.departure
  if (!departure) return
  if (numberOfEntry() !== at || jumps[at - 1] !== departure) return returnTo(departure)
  returning = true
  history.back()
}

function travel(again: (departure: Departure) => void) {
  const next = numberOfEntry()
  const button = returning
  returning = false
  if (next === undefined) return end()
  // A router may have copied our mark. Only the button asks to return across that copy.
  if (next === at) {
    if (button) returnTo(jumps[at - 1])
    return
  }
  const previous = at
  at = next
  if (at < previous) return returnTo(jumps[at])
  end()
  again(jumps[at - 1])
  // Forward can find a rebuilt figure and start a visit with a fresh departure.
  const visit = current()
  if (visit) jumps[at - 1] = visit.departure
}

let listening: AbortController | undefined
let hidden: MutationObserver | undefined

function checkPlans() {
  hidden?.disconnect()
  // A hidden plan has already run its cleanup. Its explorer can be destroyed without showing it again.
  const plan = document.querySelector('[data-relay-active] [data-relay-plan]')
  if (plan) {
    hidden ??= new MutationObserver(checkPlans)
    hidden.observe(plan.closest('[data-relay-active]')!, { attributeFilter: ['data-relay-active'] })
    return
  }
  listening?.abort()
  listening = undefined
  restore()
}

/**
 * Listens to the browser's Back and Forward while the page has a plan. Every plan calls it when it's shown.
 *
 * @param arriveAgain - Goes where a task leads without adding an entry, for Forward.
 * @returns What a plan calls when it's hidden. The listener stays while any plan is on the page.
 */
export function watch(open: typeof Sessions, arriveAgain: (departure: Departure) => void): () => void {
  sessions = open
  if (!listening) {
    listening = new AbortController()
    const { signal } = listening
    addEventListener('popstate', () => travel(arriveAgain), { signal })
    addEventListener('pagehide', restore, { signal })
  }
  return () => queueMicrotask(checkPlans)
}
