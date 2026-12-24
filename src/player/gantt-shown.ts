/** Finds what is drawn for the open view of a set of connected diagrams. */

/** The map of the open view. A view with a story gets a new one each time it opens. */
export const openMap = (root: HTMLElement) =>
  root.querySelector<HTMLElement>(':scope > figure:not([data-relay-away]) .relay-map')!

/** The drawing in a map that this width shows. A long plan on a phone is an element that holds several. */
export const shownDrawing = (map: HTMLElement) =>
  [...map.querySelectorAll<HTMLElement | SVGSVGElement>(':scope > [id]')].find((drawn) => drawn.getClientRects().length)

/**
 * The outline of a part, a state, a table or a group in the open view, or its name where that is pinned to the top
 * of a wide sequence. A box whose name doesn't fit there gives its swatch in the legend, which can be a drawing of
 * its own. It can have no size, when a story shows only the current step.
 */
export function partIn(map: HTMLElement, id: string): Element | undefined {
  const name = CSS.escape(id)
  const pinned = map.querySelector(`[data-pin="${name}"]`)
  const layout = shownDrawing(map)?.dataset.layout
  const drawn = map.querySelector(
    `:scope > [data-layout="${layout}"] :is([data-node="${name}"], [data-group="${name}"])`,
  )
  return pinned ?? drawn?.querySelector(drawn.matches('[data-node]') ? '.face' : 'rect, path') ?? undefined
}

/** The button the explorer keeps over a part or the heading of a group, when that has a diagram inside it. */
export const openerOf = (map: HTMLElement, id: string) =>
  map.querySelector<HTMLElement>(`.relay-enter[value="${CSS.escape(id)}"]`)
