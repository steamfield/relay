/** Match actual Markdown siblings and keep each view's source identities local to its run. */
import { failure, success, freeze, type Diagnostic, type Span, type Result } from '../contract.js'
import { select } from '../source/selection.mjs'
import type { ViewIndex } from '../payload/index.js'
import { pictureNames } from '../picture/kinds.js'
import type { ParsedView } from '../source/index.js'
import { blocks } from './blocks.mjs'
import { resolveChanges } from './changes.js'
import { group } from './views.mjs'

export type Host = 'markdown-it' | 'remark'
export interface Options {
  host?: Host
  mode?: 'plain' | 'marker' | 'direct'
  strict?: boolean
}
export interface LineMap {
  line: number
  start: number
  end: number
  prefix: string
  eol: string
  offset: number
  synthetic: number
}
export interface Block {
  range: Span
  body: string
  marker: string
  closed: boolean
  adjacent: boolean
  mapping: LineMap[]
  disposition: 'preserve' | 'selected' | 'error' | 'fallback'
}
export interface Root {
  id: string
  path: string
  views: ParsedView[]
  index?: ViewIndex
}

/** A named root or a diagram with embedded diagrams owns an index. */
function viewIndex(root: Root): ViewIndex {
  const scope = root.id
  const views = root.views.map(({ type, path, title, picture, nodes, groups, edges }, ordinal) => ({
    figureId: scope + '-v' + ordinal,
    ...(type && { type }),
    ...(picture && { name: pictureNames[picture.kind] }),
    path,
    title,
    nodes: nodes.map(({ id, outside, inside, self, same, shape, mark }) => ({
      id,
      outside,
      inside,
      ...(self && { self }),
      ...(same && { same }),
      ...((shape === 'note' || (type === 'class' && shape === 'round')) && { note: true as const }),
      ...(mark && { mark: true as const }),
    })),
    groups: groups.map(({ id, nodes, inside, parent }) => ({ id, nodes, inside, ...(parent && { parent }) })),
    // What waits for what in a plan isn't drawn.
    edges: type === 'gantt' ? [] : edges.map(({ id, from, to }) => ({ id, from, to })),
  }))
  return { version: 1, scope, views }
}
export interface Document {
  markdown: string
  host: Host
  revision: string
  blocks: Block[]
  roots: Root[]
  diagnostics: Diagnostic[]
}

/** Stable scope key for two hosts reading identical source. Edits also compare the full input. */
function revisionOf(source: string) {
  let h1 = 2166136261,
    h2 = 5381
  for (let i = 0; i < source.length; i++) {
    h1 = Math.imul(h1 ^ source.charCodeAt(i), 16777619)
    h2 = Math.imul(h2, 33) ^ source.charCodeAt(i)
  }
  return 'r' + (h1 >>> 0).toString(36) + '-' + (h2 >>> 0).toString(36)
}

function valid(options: Options) {
  if (
    !options ||
    typeof options !== 'object' ||
    ![Object.prototype, null].includes(Object.getPrototypeOf(options))
  )
    return false
  const { mode = 'plain', host = 'markdown-it', strict = false } = options
  return (
    Object.keys(options).every((key) => ['host', 'mode', 'strict'].includes(key)) &&
    ['plain', 'marker', 'direct'].includes(mode) &&
    ['markdown-it', 'remark'].includes(host) &&
    typeof strict === 'boolean'
  )
}

/** A strict build rejects any selected failure. A live draft keeps valid neighbors. */
export function compileDocument(markdown: unknown, options: Options = {}): Result<Document> {
  if (typeof markdown !== 'string' || !markdown.trim() || !markdown.isWellFormed())
    return failure('E_INPUT', 'Expected nonempty Markdown.', 'Paste a complete UTF-8 document.')
  if (markdown.length > 2097152 || new TextEncoder().encode(markdown).length > 2097152)
    return failure('E_LIMIT', 'Document exceeds 2 MiB.', 'Divide the document into smaller articles.')
  try {
    if (!valid(options))
      return failure(
        'E_INPUT',
        'Invalid compiler options.',
        'Use plain, marker or direct mode and a supported host.',
      )
    const { mode = 'plain', host = 'markdown-it', strict = false } = options
    const revision = revisionOf(markdown)
    const diagnostics: Diagnostic[] = []
    const records = []
    const withEmbeds = new Set<ParsedView>()
    const fences: Block[] = []
    let count = 0
    for (const block of blocks(markdown, host, mode === 'direct')) {
      const selection = select(block, mode)
      if (selection && ++count > 50)
        return failure('E_LIMIT', 'More than 50 selected fences.', 'Divide the document.', { range: block.range })
      if (selection?.children?.length) withEmbeds.add(selection.view)
      records.push({ block, selection })
      if (selection?.view) diagnostics.push(...selection.view.warnings)
      const { range, body, marker, closed, adjacent, mapping } = block
      const disposition = !selection
        ? 'preserve'
        : selection.view
          ? 'selected'
          : selection.problem.severity === 'warning'
            ? 'fallback'
            : 'error'
      fences.push({ range, body, marker, closed, adjacent, mapping, disposition })
    }
    const roots = group(
      records,
      revision,
      (item: Diagnostic) => diagnostics.push(item),
      mode === 'direct',
    ) as Root[]
    const resolved = new Set<number>()
    for (const root of roots) {
      const [first] = root.views
      if (!root.path.includes('.') && (first.pathRange || withEmbeds.has(first))) root.index = viewIndex(root)
      for (const view of root.views) resolved.add(view.fence.start)
    }
    for (const fence of fences)
      if (fence.disposition === 'selected' && !resolved.has(fence.range.start)) fence.disposition = 'error'
    if (roots.some((root) => root.views.some((view) => view.requested)))
      resolveChanges(roots, fences, (problem) => diagnostics.push(problem), diagnostics)
    if (strict && diagnostics.some((d) => d.severity === 'error')) return { ok: false, diagnostics }
    // Paths are followed last, so their problems come after those of later fences.
    diagnostics.sort((a, b) => (a.range?.start ?? 0) - (b.range?.start ?? 0))
    return success(freeze({ roots, diagnostics, markdown, revision, host, blocks: fences }))
  } catch (cause) {
    return failure('E_INTERNAL', 'Document compilation failed.', 'Check the host parser error.', { cause })
  }
}
