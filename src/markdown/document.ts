/** Match actual Markdown siblings and keep each view's source identities local to its run. */
import { failure, success, freeze, type Diagnostic, type Span, type Result } from '../contract.js'
import { select } from '../source/selection.mjs'
import type { ViewIndex } from '../payload/index.js'
import { pictureNames } from '../picture/kinds.js'
import type { ParsedView } from '../source/index.js'
import { asAdvice } from './advice.js'
import { blocks } from './blocks.mjs'
import { resolveChanges } from './changes.js'
import { group } from './views.mjs'

export type Host = 'markdown-it' | 'remark'
export interface Options {
  host?: Host
  /** Which fences are read. `warn` reads what `plain` does, and no fence without a Relay command can fail. */
  mode?: 'plain' | 'warn' | 'marker' | 'direct'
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
  /** Whether every problem in it is only a warning: an ordinary Mermaid fence read in `warn` mode. */
  lenient: boolean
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
  mode: NonNullable<Options['mode']>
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

/** The most fences of each kind, Relay's and ordinary, that one document can hold. */
export const mostFences = 50

/** Ordinary fences have a limit of their own, so they never use up the one for Relay's. */
const tooManyOrdinary = (range: Span): Diagnostic => ({
  code: 'W_IGNORED',
  severity: 'warning',
  message: 'Relay reads the first 50 ordinary Mermaid diagrams in a document. It left out this one and any after it.',
  repair: 'Divide the document.',
  range,
})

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
    ['plain', 'warn', 'marker', 'direct'].includes(mode) &&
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
        'Use plain, warn, marker or direct mode and a supported host.',
      )
    const { mode = 'plain', host = 'markdown-it', strict = false } = options
    const revision = revisionOf(markdown)
    const diagnostics: Diagnostic[] = []
    const records = []
    const withEmbeds = new Set<ParsedView>()
    const fences: Block[] = []
    let count = 0
    let lenientCount = 0
    for (const block of blocks(markdown, host, mode === 'direct')) {
      const read = select(block, mode)
      const lenient = !!read?.lenient
      const leftOut = lenient && ++lenientCount > mostFences
      if (leftOut && lenientCount === mostFences + 1) diagnostics.push(tooManyOrdinary(block.range))
      const selection = leftOut ? null : read
      if (selection && !lenient && ++count > mostFences)
        return failure('E_LIMIT', 'More than 50 selected fences.', 'Divide the document.', { range: block.range })
      if (selection?.children?.length) withEmbeds.add(selection.view)
      records.push({ block, selection })
      if (selection?.view) diagnostics.push(...selection.view.warnings)
      const { range, body, marker, closed, adjacent, mapping } = block
      const disposition = leftOut
        ? 'fallback'
        : !selection
          ? 'preserve'
          : selection.view
            ? 'selected'
            : lenient || selection.problem.severity === 'warning'
              ? 'fallback'
              : 'error'
      fences.push({ range, body, marker, closed, adjacent, mapping, lenient, disposition })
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
      if (fence.disposition === 'selected' && !resolved.has(fence.range.start))
        fence.disposition = fence.lenient ? 'fallback' : 'error'
    if (roots.some((root) => root.views.some((view) => view.requested)))
      resolveChanges(roots, fences, (problem) => diagnostics.push(problem), diagnostics)
    const found = diagnostics.map((item) => asAdvice(fences, item))
    if (strict && found.some((d) => d.severity === 'error')) return { ok: false, diagnostics: found }
    // Paths are followed last, so their problems come after those of later fences.
    found.sort((a, b) => (a.range?.start ?? 0) - (b.range?.start ?? 0))
    return success(freeze({ roots, diagnostics: found, markdown, revision, host, mode, blocks: fences }))
  } catch (cause) {
    return failure('E_INTERNAL', 'Document compilation failed.', 'Check the host parser error.', { cause })
  }
}
