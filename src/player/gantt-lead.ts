/** Points the link of a task at a figure, or takes it off so the task looks like one that leads nowhere. */

/** Follows the last word of a task that leads somewhere, as `render/gantt.ts` writes it. */
const arrow = '\u00a0→'

/**
 * Sets where a link leads. It can be called again with another figure.
 *
 * @param link - An `a[data-relay-to]` in a drawing, in a text version, or over a row.
 * @param figureId - Left out when the figure isn't on the page.
 */
export function lead(link: Element, figureId?: string) {
  if (figureId === undefined) link.removeAttribute('href')
  else link.setAttribute('href', '#' + figureId)
  const words = [...link.querySelectorAll('.relay-changes')].at(-1)
  if (!words) return
  const plain = words.textContent!.replace(arrow, '')
  words.textContent = figureId === undefined ? plain : plain + arrow
}

/** The ID of the figure a link leads to, or undefined when it leads nowhere. */
export const leadsTo = (link: Element) => link.getAttribute('href')?.slice(1)
