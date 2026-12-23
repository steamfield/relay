/** Says which figures lead to which, once all of them are written. */
import type { Diagnostic, TaskLink, ViewTies } from '../contract.js'
import type { Document, Root } from '../markdown/index.js'
import { spelledPath } from '../paths.js'
import { changesWords } from '../plan-words.js'
import type { ParsedView } from '../source/index.js'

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
 * @param written - The figure ID of every view that has HTML, by the root it's in and then by its path.
 */
export function tiesBetween(
  doc: Document, written: ReadonlyMap<Root, ReadonlyMap<string, string>>,
): ReadonlyMap<Root, Ties> {
  const linkTo = (task: string, to: string): TaskLink => {
    const target = rootOf(doc, to)
    const figureId = target && written.get(target)?.get(to)
    return { task, to, ...(figureId && { figureId }) }
  }
  const found = new Map<Root, Ties>()
  for (const root of doc.roots) {
    const ties = new Map<string, ViewTies>()
    for (const { path, plan } of root.views) {
      if (!written.get(root)?.has(path)) continue
      const links = plan?.tasks.flatMap(({ id, changes }) => (changes ? [linkTo(id, changes.view)] : []))
      if (links?.length) ties.set(path, { links })
    }
    if (ties.size) found.set(root, ties)
  }
  return found
}

/** Returns a warning for every task whose target has no HTML, at the first path its author wrote. */
export function brokenLinks(doc: Document, tied: ReadonlyMap<Root, Ties>): Diagnostic[] {
  return [...tied].flatMap(([root, ties]) =>
    root.views.flatMap((view) =>
      (ties.get(view.path)?.links ?? [])
        .filter(({ figureId }) => !figureId)
        .map(({ task, to }) => {
          const target = rootOf(doc, to)?.views.find(({ path }) => path === to)
          const request = view.requested?.find((item) => item.task.id === task)
          return {
            code: 'W_LINK',
            severity: 'warning' as const,
            message: (target?.title || spelledPath(to)) + ' couldn’t be drawn, so this task leads nowhere.',
            repair: 'Fix the error in ' + spelledPath(to) + ' first.',
            range: request?.paths[0].range ?? view.range,
          }
        }),
    ),
  )
}

/**
 * Writes down what a reader can see or follow in the ties of a root. Figure IDs are left out, because they
 * change with every edit of the other root and a reader never sees them.
 */
export function tiesText(root: Root, ties: Ties): string {
  const views = root.views.flatMap(({ path, plan }) => {
    const links = ties.get(path)?.links
    if (!links) return []
    const changes = new Map(plan?.tasks.map((task) => [task.id, task.changes]))
    return [[path, links.map(({ task, to, figureId }) => [task, to, !!figureId, changesWords(changes.get(task)!)])]]
  })
  return JSON.stringify(views)
}
