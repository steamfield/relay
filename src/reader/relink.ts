/** Keeps the links between the diagrams of one article right when only some of them were built again. */
import { decodeIndex } from '../payload/playing.js'
import { lead } from '../player/gantt-lead.js'

/**
 * Points every link to another diagram at the figure that shows it now, by the path of its view. A link whose view
 * isn't in the element leads nowhere until a later call finds it.
 *
 * @param host - The element that holds the mounted article.
 */
export function relink(host: Element) {
  const links = host.querySelectorAll('a[data-relay-to]')
  if (!links.length) return
  // Reused figures still have the IDs of the revision that drew them.
  const figures = new Map<string, string>()
  for (const script of host.querySelectorAll('[data-relay-index]')) {
    const index = decodeIndex(script.textContent)
    if (!index.ok) continue
    for (const view of index.value.views) figures.set(view.path, view.figureId)
  }
  for (const link of links) {
    const target = link.getAttribute('data-relay-to')!
    lead(link, link.closest('.relay-stale') ? undefined : figures.get(target))
  }
}
