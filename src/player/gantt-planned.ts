/** The way from a system to a task that will change it, and back. */
import type { ViewIndex } from '../payload/views.js'
import { scrollTo } from './gantt-arrive.js'
import { dataOf } from './gantt-data.js'
import { leadsTo } from './gantt-lead.js'
import { focusAt, leave, reopen } from './gantt-return.js'
import { rowOf } from './gantt-rows.js'
import { openMap } from './gantt-shown.js'
import { end, planOf, type Departure } from './gantt-visit.js'
import type { sessions as Sessions } from './playable.js'

/** A jump that didn't start in a plan. The browser's Back and Forward call it. */
export interface Way {
  /** Returns the reader to where they left, without adding an entry. */
  back(): HTMLElement | undefined
  /** The height of the link in the window before the jump. */
  top: number
  /** Goes there again, without adding an entry. */
  again(): void
}

/** The link a reader left. */
interface Origin {
  link: HTMLElement
  /** The elements around the link, the closest first. An edit in a reader replaces the inner ones. */
  around: Element[]
  /** The view it's in, or undefined for a figure on its own. */
  path?: string
  /** How far the link was from the top of the window. */
  top: number
}

const places = ':is(.relay-planned, .relay-planned-rest)'
let sessions: typeof Sessions

/**
 * Finds the link to the same task of the same plan, for one that may have been replaced. A count under the drawing
 * can lead to a task that the text version names, so the one in the same place comes first.
 */
export function sameLink(within: Element, link: HTMLElement): HTMLElement | undefined {
  const { task, relayTo } = link.dataset
  // A path has no quotes in it.
  const same = `a[data-task="${CSS.escape(task!)}"][data-relay-to="${relayTo}"]`
  const links = [...within.querySelectorAll<HTMLElement>(places + ' ' + same)]
  // It's a paragraph or an item of a list, also after an edit took the link off the page.
  const place = (one: HTMLElement) => one.parentElement!.localName
  return links.find((one) => place(one) === place(link)) ?? links[0]
}

/** Opens the plan and puts the focus on the task. Gives false when the plan can't be shown. */
function goTo(task: Departure): boolean {
  const plan = planOf(task)
  const root = plan?.closest<HTMLElement>('[data-relay-root]')
  if (!reopen(sessions, root, task.path)) return false
  const target = rowOf(plan!, task) ?? openMap(root)
  target.focus({ preventScroll: true })
  scrollTo(target, 'center')
  return true
}

/** The figure of a view, which can be hidden. An open explorer has checked its index already. */
function viewIn(root: HTMLElement, path: string) {
  const { views } = JSON.parse(root.querySelector('[data-relay-index]')!.textContent!) as ViewIndex
  return document.getElementById(views.find((view) => view.path === path)?.figureId ?? '')
}

function returnTo({ link, around, path, top }: Origin) {
  const host = around.find((element) => element.isConnected)
  const original = around.find((element) => element.matches('figure'))
  if (!original || !host) return
  let figure: HTMLElement | null | undefined = host.closest('figure')
  if (path) {
    const [name] = path.split('.')
    // As in planOf, two articles can use the same path. Only the article part of the ID survives edits.
    const article = (figure: Element) => figure.id.split('-').slice(0, -4).join()
    const paths = `[data-relay-path="${name}"], [data-relay-path^="${name}."]`
    const root = host.closest<HTMLElement>('[data-relay-active]') ??
      [...host.querySelectorAll<HTMLElement>(paths)].find((candidate) => {
        const first = candidate.querySelector('figure')
        return first && article(first) === article(original)
      })
    // An edit can have taken the link away, and then the reader stays in the view they're in.
    figure = root && viewIn(root, path)
    if (!figure || !sameLink(figure, link) || !reopen(sessions, root, path)) return
  } else figure ??= document.getElementById(original.id)
  const now = figure && sameLink(figure, link)
  if (!now) return
  // A player keeps the text version closed until a reader opens it.
  now.closest('details')?.setAttribute('open', '')
  focusAt(now, top)
  return now
}

function follow(event: MouseEvent) {
  if (event.defaultPrevented || event.button || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return
  const link = (event.target as Element).closest<HTMLElement>(`${places} a[href]`)
  const figure = link && document.getElementById(leadsTo(link)!)
  const root = figure?.closest<HTMLElement>('[data-relay-root]')
  // A plan that can't be read has no way back, so its link stays the browser's.
  if (!link || !figure || !root || !sessions.has(root) || !dataOf(figure)) return
  event.preventDefault()

  const around: Element[] = []
  for (let element = link.parentElement; element; element = element.parentElement) around.push(element)
  const { top } = link.getBoundingClientRect()
  const origin = { link, around, path: link.closest<HTMLElement>('[data-relay-active]')?.dataset.relayPath, top }
  const { task, relayTo } = link.dataset
  const both = around.filter((element) => element.contains(figure))
  const destination: Departure = { figure, around: both, path: relayTo!, task: task!, from: 'drawing', top }

  // The line of a visit can be above the link, so it goes after the link was measured.
  end()
  if (!goTo(destination) || link.closest('[data-relay-history="off"]')) return
  leave({ top, back: () => returnTo(origin), again: () => goTo(destination) })
}

/**
 * Follows the links under a drawing, wherever they are on the page. A plan inside the system it changes may not
 * have been shown yet, so this can't wait for one. Calling it again adds nothing.
 */
export function listen(open: typeof Sessions) {
  sessions = open
  document.addEventListener('click', follow)
}
