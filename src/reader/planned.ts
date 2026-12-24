/** Keeps what a system says about planned tasks right without building its diagrams again. */

/**
 * Gives every connected figure an empty place for the words, before it's mounted. A player puts back the elements
 * it started with, so a line that comes with a later edit would be gone at the next change of view.
 *
 * @param element - Holds one root of the article.
 */
export function holdPlanned(element: HTMLElement) {
  // Lane 4c.
}

/**
 * Copies the words and links into diagrams that stay on the page.
 *
 * @param kept - The element on the page. Its own elements stay, and only what is in them changes.
 * @param fresh - The same root as the new article has it. Both went through `holdPlanned`.
 * @param focused - What has the focus.
 * @returns What should have it now: the same task's new link when the old one is gone.
 */
export function refreshPlanned(kept: HTMLElement, fresh: HTMLElement, focused: Element | null): Element | null {
  // Lane 4c.
  return focused
}
