/**
 * Opens the view an address names. The browser can't bring one into sight while its explorer hides it.
 * The explorer loads this file by itself, because the first download has no room for it. That is why `sessions`
 * comes in as an argument: a value from a module the first download carries would split it.
 */
import type { ViewIndex } from '../payload/views.js'
import type { sessions as Sessions } from '../player/playable.js'

/** An open view, and the root of the explorer it's in. */
interface Place {
  root: HTMLElement
  path: string
}

let sessions: typeof Sessions
// What a reader was looking at when they left an address, so Back finds the link they followed.
const left = new Map<string, Place & { scroll: number }>()
let followed: string | undefined
let isLoading = true

/** Opens a view at its full height, and returns the one it replaced. Gives nothing when it was open already. */
function open({ root, path }: Place): Place | undefined {
  const session = sessions.get(root)
  const before = session?.current()
  if (!session || !before || before === path || !session.open(path).ok) return
  // A zoom changes the height slowly, and the browser would scroll along with it.
  for (const animation of root.getAnimations({ subtree: true })) animation.finish()
  return { root, path: before }
}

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

/** Opens the view the page's address names and brings it into sight, and returns the one it replaced. */
function show(): Place | undefined {
  const place = named()
  const before = place && open(place)
  // From the top of the root, where the names of the views around it are.
  if (before) place.root.scrollIntoView()
  return before
}

/** Opens the view the page was loaded for, unless its host or its reader has chosen another since. */
function start() {
  const place = named()
  if (!place) return
  isLoading = false
  if (sessions.get(place.root)?.current() !== place.first) return
  const [load] = performance.getEntriesByType('navigation') as PerformanceNavigationTiming[]
  // After a reload or a return from another page, the browser puts the reader back where they were.
  if (load?.type === 'navigate') show()
  else open(place)
}

function click(event: MouseEvent) {
  const { target } = event
  const link = target instanceof Element && target.closest<HTMLAnchorElement | SVGAElement>('a[href]')
  if (!link || event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return
  followed = typeof link.href === 'string' ? link.href : link.href.baseVal
  // The same address again is no change. By the next task every script has had its say about the click.
  if ([location.href, location.hash].includes(followed)) setTimeout(() => event.defaultPrevented || show())
}

function change({ oldURL, newURL }: HashChangeEvent) {
  const isLink = followed && newURL.endsWith(followed)
  const before = isLink ? undefined : left.get(newURL)
  followed = undefined
  isLoading = false
  const scroll = scrollY
  const replaced = before ? open(before) : show()
  // The browser restored the scroll while the other view was open, which can be shorter.
  if (before && replaced) scrollTo({ top: before.scroll, behavior: 'instant' })
  if (replaced) left.set(oldURL, { ...replaced, scroll })
  else left.delete(oldURL)
}

/**
 * Opens the view the page was loaded for, and from then on follows links and the browser's Back and Forward to
 * views that are hidden. A click that a script handles changes nothing here. Each explorer calls it when it's on.
 */
export function listen(open: typeof Sessions) {
  sessions = open
  addEventListener('click', click, true)
  addEventListener('hashchange', change)
  if (isLoading) start()
}
