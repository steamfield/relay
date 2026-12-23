/** The link over each task that leads somewhere, for the keyboard and for screen readers. */
import type { PlanData } from '../contract.js'
import type { Departure } from './gantt-visit.js'

/**
 * Puts a link over each task that leads somewhere, and takes the link off every task whose target isn't on the page.
 *
 * @returns What removes the links and puts back the ones it took off.
 */
export function rows(figure: HTMLElement, data: PlanData): () => void {
  // Lane 3a. Until then a task can be clicked, but not reached with Tab.
  return () => {}
}

/**
 * Finds what gets the focus when a reader comes back to a task, with its section open and in its place. It's the
 * link over the row, or the link in the text version when the reader left from there.
 */
export function rowOf(
  figure: HTMLElement,
  { task, from }: Pick<Departure, 'task' | 'from'>,
): HTMLElement | SVGElement | undefined {
  const link = `a[data-task="${CSS.escape(task)}"][href]`
  if (from === 'text') return figure.querySelector<HTMLElement>('figcaption ' + link) ?? undefined
  const drawn = [...figure.querySelectorAll<SVGElement>('.relay-map ' + link)]
  for (const { ownerSVGElement } of drawn) {
    const section = ownerSVGElement?.closest('details')
    if (section) section.open = true
  }
  return drawn.find((row) => row.getClientRects().length)
}
