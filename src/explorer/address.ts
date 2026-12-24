/**
 * Opens the view an address names. The browser can't bring one into sight while its explorer hides it.
 * The explorer loads this file by itself, because the first download has no room for it. That is why `sessions`
 * comes in as an argument: a value from a module the first download carries would split it.
 */
import type { ViewIndex } from '../payload/views.js'
import type { sessions as Sessions } from '../player/playable.js'

let sessions: typeof Sessions
let isLoading = true

/** Finds the view the page's address names, if an explorer on this page has it. */
function named() {
  const figure = document.getElementById(location.hash.slice(1))
  const root = figure?.closest<HTMLElement>('[data-relay-active]')
  if (!root) return
  // An explorer that is on has checked its index already.
  const { views } = JSON.parse(root.querySelector('[data-relay-index]')!.textContent!) as ViewIndex
  const view = views.find(({ figureId }) => figureId === figure!.id)
  return view && { root, path: view.path, first: views[0].path }
}

/** Opens the view the page's address names, if it's hidden, and brings it into sight. */
function show(scrolls = true) {
  const place = named()
  const session = place && sessions.get(place.root)
  if (!session || session.current() === place.path || !session.open(place.path).ok || !scrolls) return
  // A zoom changes the height slowly, and the scroll would end somewhere else.
  for (const animation of place.root.getAnimations({ subtree: true })) animation.finish()
  // From the top of the root, where the names of the views around it are.
  place.root.scrollIntoView({ behavior: 'instant' })
}

/** Opens the view the page was loaded for, unless its host or its reader has chosen another since. */
function start() {
  const place = named()
  if (!place) return
  isLoading = false
  if (sessions.get(place.root)?.current() !== place.first) return
  const [load] = performance.getEntriesByType('navigation') as PerformanceNavigationTiming[]
  // After a reload or a return from another page, the browser puts the reader back where they were.
  show(load?.type === 'navigate')
}

function click(event: MouseEvent) {
  const { target } = event
  const link = target instanceof Element && target.closest<HTMLAnchorElement | SVGAElement>('a[href]')
  if (!link || event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return
  const address = typeof link.href === 'string' ? link.href : link.href.baseVal
  // The same address again is no change. By the next task every script has had its say about the click.
  if ([location.href, location.hash].includes(address)) setTimeout(() => event.defaultPrevented || show())
}

function change() {
  isLoading = false
  show()
}

/**
 * Opens the view the page was loaded for, and from then on every hidden view that the address comes to name. An
 * address that names none leaves the open view as it is. A click that a script handles changes nothing here.
 * Each explorer calls it when it's on.
 */
export function listen(open: typeof Sessions) {
  sessions = open
  addEventListener('click', click, true)
  addEventListener('hashchange', change)
  if (isLoading) start()
}
