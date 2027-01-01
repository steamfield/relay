/** The link over each task that leads somewhere, for the keyboard and for screen readers. */
import type { PlanData } from '../contract.js'
import { changesWords } from '../plan-words.js'
import { lead, leadsTo } from './gantt-lead.js'
import { shownDrawing } from './gantt-shown.js'
import type { Departure } from './gantt-visit.js'
import { scaleOf } from './scale.js'

const linkTo = (task: string) => `a[data-task="${CSS.escape(task)}"]`

/** Makes the link over a task. It copies the address of the drawn one, and a reader changes the two together. */
function rowFor(task: PlanData['tasks'][number], drawn: Element) {
  const row = document.createElement('a')
  row.className = 'relay-row'
  // `place` takes an empty address off again.
  for (const name of ['href', 'data-task', 'data-relay-to']) row.setAttribute(name, drawn.getAttribute(name) ?? '')
  row.setAttribute('aria-label', task.name + ', ' + changesWords(task).replace('C', 'c'))
  return row
}

/** Puts every row over the outline of its task, and hides the rows of what this width or a closed section hides. */
function placeRows(map: HTMLElement) {
  const drawing = shownDrawing(map)
  const origin = map.getBoundingClientRect()
  const scale = scaleOf(map)
  for (const row of map.querySelectorAll<HTMLElement>(':scope > .relay-row')) {
    const ring = drawing?.querySelector(linkTo(row.dataset.task!) + ' .relay-ring')
    // A browser can keep the old size of what a closed section hides.
    row.hidden = !ring || ring.matches('details:not([open]) > :not(summary) *')
    if (!ring || row.hidden) continue
    const box = ring.getBoundingClientRect()
    Object.assign(row.style, {
      left: (box.left - origin.left) / scale - map.clientLeft + map.scrollLeft + 'px',
      top: (box.top - origin.top) / scale - map.clientTop + map.scrollTop + 'px',
      width: box.width / scale + 'px',
      height: box.height / scale + 'px',
    })
  }
}

/**
 * Puts a link over each task that leads somewhere, and takes the link off every task whose target isn't on the page.
 *
 * @returns What removes the links and puts back the ones it took off.
 */
export function rows(figure: HTMLElement, data: PlanData): () => void {
  const map = figure.querySelector<HTMLElement>('.relay-map')!
  const added = data.tasks.flatMap((task) => {
    const drawn = map.querySelector(linkTo(task.id))
    return drawn ? [rowFor(task, drawn)] : []
  })
  map.append(...added)

  const takenOff = new Map<Element, string>()
  function takeOffDeadLinks() {
    // A reader mounts a plan before it's on the page, where no target can be found yet.
    if (!figure.isConnected) return
    for (const link of figure.querySelectorAll('a[data-task][href]')) {
      const id = leadsTo(link)!
      if (document.getElementById(id)) continue
      takenOff.set(link, id)
      lead(link)
    }
  }
  function place() {
    takeOffDeadLinks()
    placeRows(map)
  }
  const observer = new ResizeObserver(place)
  // The drawing with sections too: a map at its greatest height keeps it when one opens or closes.
  for (const element of [map, ...map.querySelectorAll('.relay-sections')]) observer.observe(element)
  place()
  return () => {
    observer.disconnect()
    for (const row of added) row.remove()
    for (const [link, id] of takenOff) if (leadsTo(link) === undefined) lead(link, id)
  }
}

/**
 * Finds what gets the focus when a reader comes back to a task, with its section open and in its place. It's the
 * link over the row, or the link in the text version when the reader left from there.
 */
export function rowOf(
  figure: HTMLElement,
  { task, from }: Pick<Departure, 'task' | 'from'>,
): HTMLElement | SVGElement | undefined {
  if (from === 'text') return figure.querySelector<HTMLElement>(`figcaption ${linkTo(task)}[href]`) ?? undefined
  const map = figure.querySelector<HTMLElement>('.relay-map')!
  const section = shownDrawing(map)?.querySelector(linkTo(task))?.closest('details')
  if (section) section.open = true
  placeRows(map)
  const row = map.querySelector<HTMLElement>(`:scope > .relay-row${linkTo(task).slice(1)}`)
  return row?.getClientRects().length ? row : undefined
}
