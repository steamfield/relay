/** Keeps what a system says about planned tasks right without building its diagrams again. */
import { sameLink } from '../player/gantt-planned.js'

/**
 * Gives every connected figure an empty place for the words, before it's mounted. A player puts back the elements
 * it started with, so a line that comes with a later edit would be gone at the next change of view.
 *
 * @param element - Holds one root of the article.
 */
export function holdPlanned(element: HTMLElement) {
  for (const caption of element.querySelectorAll('[data-relay-root] > figure > figcaption')) {
    if (!caption.parentElement!.querySelector(':scope > .relay-planned')) {
      const line = document.createElement('div')
      line.className = 'relay-planned'
      caption.before(line)
    }
    if (!caption.querySelector(':scope > .relay-planned-rest')) {
      const rest = document.createElement('ul')
      rest.className = 'relay-planned-rest'
      caption.insertBefore(rest, caption.querySelector(':scope > .relay-transcript'))
    }
  }
}

/**
 * Copies the words and links into diagrams that stay on the page.
 *
 * @param kept - The element on the page. Its own elements stay, and only what is in them changes.
 * @param fresh - The same root as the new article has it. Both went through `holdPlanned`.
 * @param focused - What has the focus.
 * @returns What should have it now: the same task's new link, or the summary of the closed text version it's in.
 */
export function refreshPlanned(kept: HTMLElement, fresh: HTMLElement, focused: Element | null): Element | null {
  const link = kept.contains(focused) ? plannedLink(focused) : undefined
  for (const kind of ['.relay-planned', '.relay-planned-rest']) {
    const places = fresh.querySelectorAll(kind)
    // While the page prints, a player has a copy of the text version. It goes when the printing is over.
    kept.querySelectorAll(kind + ':not(.relay-print *)').forEach((place, index) => {
      place.replaceChildren(...places[index].childNodes)
    })
  }
  if (!link) return focused
  const now = openLink(kept, link)
  // The text version pauses a story when it opens, so an edit leaves it closed and the focus on what opens it.
  return now?.closest('details:not([open])')?.querySelector('summary') ?? now ?? null
}

/** Gives the control back when it's a link to a planned task. */
export const plannedLink = (control: Element | null) =>
  control?.closest<HTMLElement>(':is(.relay-planned, .relay-planned-rest) a') ?? undefined

const openLink = (element: HTMLElement, link: HTMLElement) =>
  sameLink(element.querySelector('figure:not([data-relay-away])')!, link)

/** Finds the link to the same task in the open view, and opens the text version when it's in there. */
export function sameLinkIn(element: HTMLElement, link: HTMLElement): HTMLElement | null {
  const now = openLink(element, link)
  // A new player starts with its text version closed.
  now?.closest('details')?.setAttribute('open', '')
  return now ?? null
}
