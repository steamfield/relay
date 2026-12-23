/** Lists every place in one run of diagrams that names a part, and says which places mean the same part. */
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
  range: Span
}

const parentOf = (path: string) => path.slice(0, path.lastIndexOf('.'))

/** Follows neighbors and borrowed copies to where the part comes from, as long as its ID stays the same. */
function sourceOf(views: Map<string, Root['views'][number]>, view: string, id: string): string {
  const node = views.get(view)?.nodes.find((candidate) => candidate.id === id)
  if (!node?.outside) return view + '.' + id
  if (node.same === undefined) return sourceOf(views, parentOf(view), id)
  const home = parentOf(node.same)
  return node.same === home + '.' + id ? sourceOf(views, home, id) : view + '.' + id
}

/** Narrows the range of a path to one of its segments. A range that isn't exactly the path stays whole. */
function segmentRange(range: Span, path: string, offset: number, length: number): Span {
  if (range.end - range.start !== path.length) return range
  const [start, column] = [range.start + offset, range.column + offset]
  return { start, end: start + length, line: range.line, column, endColumn: column + length }
}

/** Returns every mention of every node and named group in a run, in source order. */
export function mentionsIn(run: Root): Mention[] {
  const views = new Map(run.views.map((view) => [view.path, view]))
  const mention = (view: string, id: string, range: Span) => ({
    view,
    id,
    part: sourceOf(views, view, id),
    range,
  })
  function alongPath(path: string, range: Span): Mention[] {
    const mentions: Mention[] = []
    let view = ''
    for (const id of path.split('.')) {
      // The first segment is the root, which isn't a part.
      if (views.has(view))
        mentions.push(mention(view, id, segmentRange(range, path, view.length + 1, id.length)))
      view += (view && '.') + id
    }
    return mentions
  }
  return run.views
    .flatMap(({ path, pathRange, mentions, actions }) => [
      ...mentions.map(({ id, range }) => mention(path, id, range)),
      ...(pathRange ? alongPath(path, pathRange) : []),
      ...actions
        .filter(({ name }) => name === 'same')
        .flatMap(({ args, argumentRanges }) => alongPath(args[1], argumentRanges[1])),
    ])
    .sort((a, b) => a.range.start - b.range.start)
}

/** Tells whether a mention's range holds its ID. A place that couldn't be mapped has the range of its fence. */
export const isExact = (markdown: string, { id, range }: Mention) =>
  markdown.slice(range.start, range.end) === id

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
