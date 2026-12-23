/** Lists every place in one run of diagrams that names a part, and says which places mean the same part. */
import { join, parentOf, readPath, segment } from '../paths.js'
import type { NamedRange } from '../source/index.js'
import type { Span } from '../contract.js'
import type { Document, Root } from '../markdown/index.js'

/** `root` is the index of the run in the document, since two runs in one file can use the same paths. */
export interface PartName {
  root: number
  view: string
  id: string
}
/** One place that names a part. */
export interface Mention {
  /** The view the part is in. For a segment of a path, that is the view the path has reached. */
  view: string
  id: string
  /** Shared by every copy of one part that is spelled the same: the path of the copy the others come from. */
  part: string
  command: boolean
  range: Span
}

/** Follows neighbors and borrowed copies to where the part comes from, as long as its ID stays the same. */
function sourceOf(views: Map<string, Root['views'][number]>, view: string, id: string): string {
  const node = views.get(view)?.nodes.find((candidate) => candidate.id === id)
  if (!node?.outside) return join(view, id)
  if (node.same === undefined) return sourceOf(views, parentOf(view), id)
  const home = parentOf(node.same)
  return node.same === join(home, id) ? sourceOf(views, home, id) : join(view, id)
}

/** Returns every mention of every node and named group in a run, in source order. */
export function mentionsIn(run: Root): Mention[] {
  const views = new Map(run.views.map((view) => [view.path, view]))
  const mention = (view: string, { id, range }: NamedRange, command: boolean) => ({
    command,
    view,
    id,
    part: sourceOf(views, view, id),
    range,
  })
  function alongPath([root, ...names]: NamedRange[] = []): Mention[] {
    if (!root) return []
    let view = segment(root.id)
    const mentions: Mention[] = []
    for (const name of names) {
      if (views.has(view)) mentions.push(mention(view, name, true))
      view = join(view, name.id)
    }
    return mentions
  }
  return run.views
    .flatMap(({ path, pathSegments, mentions, actions }) => {
      const commandsStart = actions[0]?.range.start ?? Infinity
      return [
        ...mentions.map((name) => mention(path, name, name.range.start >= commandsStart)),
        ...alongPath(pathSegments),
        ...actions.flatMap(({ segments }) => alongPath(segments)),
      ]
    })
    .sort((a, b) => a.range.start - b.range.start)
}

/** Tells whether a mention's range holds its ID. A place that couldn't be mapped has the range of its fence. */
export function isExact(markdown: string, { id, range }: Mention) {
  const written = markdown.slice(range.start, range.end)
  if (written === id) return true
  const names = readPath(written)
  return names?.length === 1 && names[0].id === id
}

/**
 * Finds the part named at an offset in the Markdown, counting the position just after the name.
 * Returns undefined for anything else, such as a label, a step, prose or the ID of a root view.
 */
export function partAt(document: Document, offset: number): (PartName & { range: Span }) | undefined {
  for (const [root, run] of document.roots.entries()) {
    const found = mentionsIn(run).find(
      (mention) =>
        mention.range.start <= offset && offset <= mention.range.end && isExact(document.markdown, mention),
    )
    if (found) return { root, view: found.view, id: found.id, range: found.range }
  }
}
