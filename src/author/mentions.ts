/** Lists every place in one run of diagrams that names a part, and says which places mean the same part. */
import { idsIn, join, parentOf, readPath, segment, spelledId, spelledPath } from '../paths.js'
import type { NamedRange, ParsedView } from '../source/index.js'
import { failure, type Diagnostic, type DiagramType, type Span } from '../contract.js'
import { refusal, spellClassId, spellErId } from '../source/mermaid/ids.js'
import { graphId } from '../source/names.mjs'
import type { Document, Root } from '../markdown/index.js'
import { changesMentions } from './changes.js'

/** `root` is the index of the run in the document, since two runs in one file can use the same paths. */
export interface PartName {
  root: number
  view: string
  id: string
}
/** A part an author named by its path, and the line its run starts on. */
export interface NamedPart extends PartName {
  line: number
}
/** One place that names a part. */
export interface Mention {
  /** The view the part is in. For a segment of a path, that is the view the path has reached. */
  view: string
  id: string
  /** Shared by every copy of one part that is spelled the same: the path of the copy the others come from. */
  part: string
  syntax: 'command' | DiagramType
  range: Span
}

/** Follows copies to where the part comes from, as long as its ID stays the same. */
function sourceOf(views: Map<string, Root['views'][number]>, view: string, id: string): string {
  const node = views.get(view)?.nodes.find((candidate) => candidate.id === id)
  if (!node?.outside && !node?.self) return join(view, id)
  if (node.same === undefined) return sourceOf(views, parentOf(view), id)
  const home = parentOf(node.same)
  return node.same === join(home, id) ? sourceOf(views, home, id) : join(view, id)
}

/** Returns every mention of every node and named group in a run, in source order. */
export function mentionsIn(document: Document, run: Root): Mention[] {
  const views = new Map(run.views.map((view) => [view.path, view]))
  const mention = (view: string, { id, range }: NamedRange, command: boolean): Mention => ({
    syntax: command ? 'command' : views.get(view)?.type ?? 'flowchart',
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
      const inCommand = ({ start, end }: Span) =>
        actions.some(({ range }) => range.start <= start && end <= range.end)
      return [
        ...mentions.map((name) => mention(path, name, inCommand(name.range))),
        ...alongPath(pathSegments),
        ...actions.flatMap(({ segments }) => alongPath(segments)),
      ]
    })
    .concat(changesMentions(document, run))
    .sort((a, b) => a.range.start - b.range.start)
}

/** The start of a line that gives colors, up to one of the names in it. */
const STYLES = /(?:^|;)[ \t>]*(?:class|style)[ \t][^;]*$/
const CLASS_STYLE = /(?:^|;)[ \t>]*style[ \t][^;]*$/i
const CSS_LIST = /(?:^|;)[ \t>]*cssClass[ \t]+"[^"]*$/i
const lineBefore = (markdown: string, end: number) => markdown.slice(markdown.lastIndexOf('\n', end - 1) + 1, end)
const ALIAS = /^(?:[ \t]*@\{|[ \t]+as[ \t])/

function badId(document: Document, view: ParsedView, mentions: Mention[], next: unknown) {
  const [{ id, range }] = mentions
  const kind = view.groups.some((group) => group.id === id) ? 'group' : 'node'
  const name = typeof next === 'string' ? next : ''
  const where = spelledPath(view.path)
  try {
    if (view.type) {
      const aliased = mentions.some(
        ({ syntax, range }) => syntax === 'sequence' && ALIAS.test(document.markdown.slice(range.end)),
      )
      const styles = view.type === 'class' ? CLASS_STYLE : STYLES
      const styled = mentions.some(({ range }) => styles.test(lineBefore(document.markdown, range.start)))
      const reason = refusal(name, view.type, kind, { aliased, styled })
      if (reason) return failure('E_SYNTAX', reason, 'Choose another name for ' + where + '.', { range })
    } else graphId(name, range, kind, document.markdown)
  } catch (error) {
    const { diagnostic } = error as { diagnostic?: Diagnostic }
    if (!diagnostic) throw error
    if (view.type === 'gantt')
      return failure('E_SYNTAX', 'This plan cannot use this task ID.', 'Choose another task ID.', { range })
    if (view.type === 'class')
      return failure('E_SYNTAX', 'This class diagram cannot use this name.', 'Choose another name.', { range })
    if (view.type === 'er')
      return failure('E_SYNTAX', 'This ER diagram cannot use this name.', 'Choose another name.', { range })
    if (view.type === 'sequence') {
      const message = 'The sequence ' + where + ' cannot use this name.'
      return failure(diagnostic.code, message, 'Choose another participant or box name.', { range })
    }
    const message = 'The flowchart ' + where + ' cannot use this ID. ' + diagnostic.message
    return failure(diagnostic.code, message, diagnostic.repair, { range })
  }
}

/** Check the name in every diagram that uses it before changing any of them. */
export function checkMentions(document: Document, run: Root, family: Mention[], next: string) {
  for (const diagram of run.views) {
    const mentions = family.filter(({ view }) => view === diagram.path)
    if (!mentions.length) continue
    const refused = badId(document, diagram, mentions, next)
    if (refused) return refused
  }
  const inexact = family.find((mention) => !isExact(document.markdown, mention))
  if (inexact)
    return failure(
      'E_INPUT',
      `A mention of ${inexact.id} has no exact source range.`,
      'Edit the Markdown directly.',
      { range: inexact.range },
    )
}

/**
 * Spell a name in a command or a diagram.
 * Beside a flowchart link, Mermaid reads an `o` or `x` as a circle or cross, and a dash or dot as more line.
 */
export function spellMention(markdown: string, { range: { start, end }, syntax }: Mention, next: string) {
  if (syntax === 'command') return spelledId(next)
  if (syntax === 'class') return CSS_LIST.test(lineBefore(markdown, start)) ? next : spellClassId(next)
  if (syntax === 'er') return spellErId(next)
  if (syntax !== 'flowchart') return next
  const before = /[-=.~]/.test(markdown[start - 1] ?? '') && /^[ox<>=.~-]/.test(next)
  const after = /[-=.~<]/.test(markdown[end] ?? '') && /[ox<=.~-]$/.test(next)
  return (before ? ' ' : '') + next + (after ? ' ' : '')
}

/** Tells whether a mention's range holds its ID. A place that couldn't be mapped has the range of its fence. */
function isExact(markdown: string, { id, range, syntax }: Mention) {
  const written = markdown.slice(range.start, range.end)
  if (written === id) return true
  if (syntax === 'class') return written === '`' + id + '`'
  // A name in a sequence can be written with entity codes, but it stays on one line and a fence never does.
  if (syntax === 'sequence') return !/[\r\n]/.test(written)
  const names = readPath(written)
  return names?.length === 1 && names[0].id === id
}

/**
 * Finds the part named at an offset in the Markdown, counting the position just after the name.
 * Returns undefined for anything else, such as a label, a step, prose or the ID of a root view.
 */
export function partAt(document: Document, offset: number): (PartName & { range: Span }) | undefined {
  for (const [root, run] of document.roots.entries()) {
    const found = mentionsIn(document, run).find(
      (mention) =>
        mention.range.start <= offset && offset <= mention.range.end && isExact(document.markdown, mention),
    )
    if (found) return { root, view: found.view, id: found.id, range: found.range }
  }
}

/** Reads a path in either spelling: as an author writes it, or as a summary gives it, `api%2Ev2.db`. */
function idsNamed(path: string): string[] {
  if (!path.isWellFormed()) return []
  const written = readPath(path)
  if (written) return written.map(({ id }) => id)
  try {
    const ids = idsIn(path)
    return ids.every(Boolean) && ids.map(segment).join('.') === path ? ids : []
  } catch {
    return []
  }
}

/**
 * Reads a part's path, such as `shop.orders` or `shop."api v2"`: the view, then the ID.
 * Returns one name for each run that has the view, whether or not the view has the part. `line` is where the
 * view's fence starts.
 */
export function partsNamed(document: Document, path: string): NamedPart[] {
  const ids = idsNamed(path)
  const id = ids.pop()
  if (id === undefined || !ids.length) return []
  const view = ids.map(segment).join('.')
  return document.roots.flatMap(({ views }, root) => {
    const found = views.find((candidate) => candidate.path === view)
    return found ? [{ root, view, id, line: found.fence.line }] : []
  })
}
