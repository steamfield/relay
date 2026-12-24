/** Says which figures lead to which, once all of them are written. */
import type { Diagnostic, Planned, TaskLink, ViewTies } from '../contract.js'
import type { Document, Root } from '../markdown/index.js'
import { parentOf, spelledPath } from '../paths.js'
import { changesInFull } from '../plan-words.js'
import type { ParsedView } from '../source/index.js'

/** The figure ID of every view that has HTML, by the root it's in and then by its path. */
export type Written = ReadonlyMap<Root, ReadonlyMap<string, string>>

/** What the figures of one root take from other roots, by the path of the view. */
export type Ties = ReadonlyMap<string, ViewTies>

/** Tells whether a view is a plan with a task that names what it changes. */
const hasChanges = ({ plan }: ParsedView) => !!plan?.tasks.some(({ changes }) => changes)

/** Tells whether any figure of a document can lead to another one. */
export const mayHaveTies = (doc: Document) => doc.roots.some(({ views }) => views.some(hasChanges))

/** The root that a stored path starts in. A path never leads into a diagram its author didn't name. */
function rootOf(doc: Document, path: string) {
  const [name] = path.split('.')
  return doc.roots.find(({ views: [first] }) => first.path === name && first.pathRange)
}

/**
 * Finds the ties of every root that has any. A view without HTML has none, because nobody can follow them.
 */
export function tiesBetween(doc: Document, written: Written): ReadonlyMap<Root, Ties> {
  const linkTo = (task: string, to: string): TaskLink => {
    const target = rootOf(doc, to)
    const figureId = target && written.get(target)?.get(to)
    return { task, to, ...(figureId && { figureId }) }
  }
  const planned = plannedIn(doc, written)
  const found = new Map<Root, Ties>()
  for (const root of doc.roots) {
    const ties = new Map<string, ViewTies>()
    for (const { path, plan } of root.views) {
      if (!written.get(root)?.has(path)) continue
      const links = plan?.tasks.flatMap(({ id, changes }) => (changes ? [linkTo(id, changes.view)] : []))
      const tasks = planned.get(root)?.get(path)
      if (links?.length || tasks) ties.set(path, { ...(links?.length && { links }), ...(tasks && { planned: tasks }) })
    }
    if (ties.size) found.set(root, ties)
  }
  return found
}

/**
 * Finds the tasks that will change each view, by its root and then its path, in the order of their dates.
 * A view that no task changes isn't in it.
 */
function plannedIn(doc: Document, written: Written): ReadonlyMap<Root, ReadonlyMap<string, Planned[]>> {
  // Lane 4a.
  return new Map()
}

/** Returns the outermost view on the way to `path` that has no HTML. Its own layout failed, and took the rest along. */
function firstMissing(path: string, figures?: ReadonlyMap<string, string>): string {
  const outer = parentOf(path)
  return outer && !figures?.has(outer) ? firstMissing(outer, figures) : path
}

/**
 * Returns a warning for every task whose target has no HTML, at the first path its author wrote.
 * @param stopped - The path of the view that couldn't be written, for every root that lost all its HTML to it.
 */
export function brokenLinks(
  doc: Document, tied: ReadonlyMap<Root, Ties>, written: Written, stopped: ReadonlyMap<Root, string>,
): Diagnostic[] {
  return [...tied].flatMap(([root, ties]) =>
    root.views.flatMap((view) =>
      (ties.get(view.path)?.links ?? [])
        .filter(({ figureId }) => !figureId)
        .map(({ task, to }) => {
          // A path that names no view was refused when the document compiled.
          const target = rootOf(doc, to)!
          const { title } = target.views.find(({ path }) => path === to)!
          const request = view.requested?.find((item) => item.task.id === task)
          return {
            code: 'W_LINK',
            severity: 'warning' as const,
            message: title + ' couldn’t be drawn, so this task leads nowhere.',
            repair: 'Fix the error in ' + spelledPath(stopped.get(target) ?? firstMissing(to, written.get(target))) + ' first.',
            range: request?.paths[0].range ?? view.range,
          }
        }),
    ),
  )
}

/**
 * Writes down what a reader can see or follow in the ties of a root. Figure IDs are left out, because they
 * change with every edit of the other root and a reader never sees them. So are planned tasks, because a reader
 * can bring those up to date in diagrams that stay on the page.
 *
 * @returns Undefined when no task of the root leads anywhere.
 */
export function tiesText(root: Root, ties: Ties): string | undefined {
  const views = root.views.flatMap(({ path, plan }) => {
    const links = ties.get(path)?.links
    if (!links) return []
    const changes = new Map(plan?.tasks.map((task) => [task.id, task.changes]))
    return [[path, links.map(({ task, to, figureId }) => [task, to, !!figureId, changesInFull(changes.get(task)!)])]]
  })
  return views.length ? JSON.stringify(views) : undefined
}
