/** The one arrival on this page: where the reader came from, what is shown for it, and when it's over. */
import type { PlanData } from '../contract.js'

/** The task a reader left. */
export interface Departure {
  /** The plan as it was then. A reader can have built it again since, so ask `planOf`. */
  figure: HTMLElement
  /** The elements around both diagrams, the closest first. An edit in a reader replaces the inner ones. */
  around: Element[]
  /** The path of the plan's view, and the ID of the task in it. */
  path: string
  task: string
  /** Whether the reader followed the task in the drawing or in the text version. */
  from: 'drawing' | 'text'
  /** How far what they followed was from the top of the window. */
  top: number
}
/** What a reader sees in the system they arrived in, and where they came from. */
export interface Visit {
  departure: Departure
  /** What the plan says about the task. */
  task: PlanData['tasks'][number]
  /** Empty when the plan has none. */
  title: string
  /** The connected diagrams the reader arrived in. */
  root: HTMLElement
}

let open: { visit: Visit; close: () => void } | undefined

/** The visit under way, if there is one. */
export const current = () => open?.visit

/** Ends the visit under way and takes off what is shown for it. It moves nothing. */
export function end() {
  const ended = open
  open = undefined
  ended?.close()
}

/** What the figures of one article share. The rest of an ID is two hashes, a place in the source and a view. */
export const articleOf = ({ id }: Element) => id.split('-').slice(0, -4).join()

/** The figure of the plan a reader left, or of the same plan built again. Its view needn't be the one shown. */
export function planOf({ figure, around, path }: Departure): HTMLElement | undefined {
  if (figure.closest('[data-relay-active]')?.isConnected) return figure
  // The words of a task can't hold this text, because JSON escapes a quote in them.
  const named = `"path":${JSON.stringify(path)}`
  const host = around.find((element) => element.isConnected)
  const plans = [...(host?.querySelectorAll('[data-relay-active] [data-relay-plan]') ?? [])]
  return plans.filter((data) => data.textContent!.includes(named)).map((data) => data.closest('figure')!)
    // The closest element left can hold other articles, and one of them can have a plan with the same path.
    .find((plan) => articleOf(plan) === articleOf(figure))
}

/**
 * Starts a visit in place of the one under way. It ends when either diagram is taken off the page or loses its
 * explorer. A plan that was built again by then is the same one.
 *
 * @param close - Takes off everything shown for the visit.
 */
export function start(visit: Visit, close: () => void) {
  end()
  const { root, departure } = visit
  const watcher = new MutationObserver(watch)
  function watch(changes: MutationRecord[] = []) {
    const plan = planOf(departure)?.closest('[data-relay-root]')
    // Any change ends it, because a root that was mounted again by now has the attribute back.
    if (!plan || changes.some(({ target }) => target === root)) return end()
    for (const element of [root, plan]) watcher.observe(element, { attributeFilter: ['data-relay-active'] })
  }
  open = {
    visit,
    close() {
      watcher.disconnect()
      close()
    },
  }
  watch()
}
