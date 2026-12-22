import { failure, success, type Diagram, type Result, type Span } from '../contract.js'
import { prepareFitted } from '../core/prepare.js'
import type { Fit } from '../layout/fit.js'
import type { Document, Root } from '../markdown/index.js'
import { encodeIndex, type ViewIndex } from '../payload/index.js'
import type { ParsedView } from '../source/index.js'
import { renderFigure } from '../render/index.js'
import {
  analyze,
  DEFAULT_WIDTH,
  finding,
  options,
  report,
  type Finding,
  type PublishOptions,
  type ValidationReport,
} from './checks.js'
import { fitWarning } from './fit.js'

export interface PreparedView {
  id: string
  range: Span
  scene: Diagram
  /** How the wide drawing sits in the column it was composed for. */
  fit: Fit
}
export interface PreparedRoot {
  id: string
  path: string
  views: PreparedView[]
  html: string
}
export interface Publication {
  /** The column, in CSS pixels, that wide drawings were composed for. */
  width: number
  roots: PreparedRoot[]
  diagnostics: Finding[]
  report: ValidationReport
}

/** Lets an interactive host choose which root compiles next and show each one as it finishes. */
export interface Progress {
  next(remaining: readonly number[]): Promise<number>
  ready(index: number, root: PreparedRoot): void
}

function cancelled() {
  return failure('E_CANCELLED', 'This document build was cancelled.', 'Prepare the latest revision.')
}

type Scenes = Map<string, { scene: Diagram; fit: Fit }>

const parentOf = (path: string) => path.slice(0, path.lastIndexOf('.'))

/** Lay out children first, so a parent never counts the inside of a view that failed. */
async function layOut(doc: Document, views: ParsedView[], opts: PublishOptions) {
  const document = opts.instanceId ?? doc.revision
  const scenes: Scenes = new Map()
  const problems: Finding[] = []
  for (const view of [...views].reverse()) {
    if (opts.signal?.aborted) return
    const prune = <T extends { inside: number; id: string }>(part: T) =>
      part.inside && !scenes.has(view.path + '.' + part.id) ? { ...part, inside: 0 } : part
    const prepared = await prepareFitted(
      { ...view, nodes: view.nodes.map(prune), groups: view.groups.map(prune) },
      opts.width ?? DEFAULT_WIDTH,
    )
    if (prepared.ok) scenes.set(view.path, prepared.value)
    else
      for (const d of prepared.diagnostics)
        problems.push(finding(doc, document, { ...d, range: d.range ?? view.range }, 'layout'))
  }
  return { scenes, problems }
}

/** The views a reader can reach: laid out, and so is every view around them. */
function reachable(views: ParsedView[], scenes: Scenes) {
  const paths = new Set<string>()
  for (const [i, { path }] of views.entries())
    if (scenes.has(path) && (!i || paths.has(parentOf(path)))) paths.add(path)
  return paths
}

/**
 * A borrowed part whose original isn't published belongs to the view that still draws it.
 * Returns nothing when every original is there.
 */
function adoptOrphans(views: ParsedView[], published: Set<string>): ParsedView[] | undefined {
  const adopted = new Map<string, number>()
  const owned = views.map((view) => {
    if (!published.has(view.path)) return view
    const nodes = view.nodes.map((node) => {
      const { same, ...local } = node
      if (!same || published.has(parentOf(same))) return node
      adopted.set(view.path, (adopted.get(view.path) ?? 0) + 1)
      return { ...local, outside: false }
    })
    return { ...view, nodes }
  })
  if (!adopted.size) return
  return owned.map((view) => {
    const recount = <T extends { inside: number; id: string }>(part: T) => ({
      ...part,
      inside: part.inside + (adopted.get(view.path + '.' + part.id) ?? 0),
    })
    return { ...view, nodes: view.nodes.map(recount), groups: view.groups.map(recount) }
  })
}

/** Compile one root. Remove failed destinations, and settle who owns each part, before drawing any figure. */
async function buildRoot(doc: Document, root: Root, opts: PublishOptions, errors: Finding[]) {
  const document = opts.instanceId ?? doc.revision
  const scope = opts.instanceId ? opts.instanceId + '-' + root.id : root.id
  const width = opts.width ?? DEFAULT_WIDTH
  let sources = root.views
  let laid = await layOut(doc, sources, opts)
  // Adopting a part changes its parent's text, which can fail another layout. Each pass adopts at least one.
  while (laid) {
    const owned = adoptOrphans(sources, reachable(sources, laid.scenes))
    if (!owned) break
    sources = owned
    laid = await layOut(doc, sources, opts)
  }
  if (!laid) return
  errors.push(...laid.problems)

  const views: PreparedView[] = []
  const figures: string[] = []
  const index: ViewIndex = { version: 1, scope, views: [] }
  const published = reachable(sources, laid.scenes)
  for (const [i, view] of sources.entries()) {
    const prepared = laid.scenes.get(view.path)
    if (!prepared || !published.has(view.path)) continue
    const { scene, fit } = prepared
    const id = root.index ? scope + '-v' + views.length : scope
    const html = renderFigure(scene, { instanceId: id, theme: opts.theme })
    if (!html.ok) {
      for (const d of html.diagnostics)
        errors.push(finding(doc, document, { ...d, range: view.range }, 'render'))
      return
    }
    // A view nobody can see gets no advice about its shape. A reader would find it on the empty fence.
    const warning = fitWarning(view, fit, width)
    if (warning) errors.push(finding(doc, document, warning, 'layout'))
    if (root.index) {
      const entry = root.index.views[i]
      index.views.push({
        ...entry,
        figureId: id,
        nodes: view.nodes.map(({ id, same }, j) => ({
          id,
          outside: scene.nodes[j].outside,
          inside: scene.nodes[j].inside,
          ...(same && { same }),
        })),
        groups: entry.groups.map((g, j) => ({ ...g, inside: scene.groups[j].inside })),
      })
    }
    views.push({ id, range: view.range, scene, fit })
    figures.push(html.value)
  }
  if (!views.length) return
  let html = figures.join('')
  if (root.index) {
    const encoded = encodeIndex(index)
    if (!encoded.ok) {
      for (const d of encoded.diagnostics)
        errors.push(finding(doc, document, { ...d, range: views[0].range }, 'render'))
      return
    }
    html =
      '<section data-relay-root="' +
      scope +
      '">' +
      html +
      '<script type="application/json" data-relay-index>' +
      encoded.value +
      '</script></section>'
  }
  return { id: scope, path: root.path, views, html }
}

/** A strict build rejects malformed input before scheduling any layouts. */
export async function assemble(markdown: unknown, opts: PublishOptions): Promise<Result<Publication>> {
  if (opts.signal?.aborted) return cancelled()
  const parsed = analyze(markdown, opts)
  if (!parsed.ok) return parsed
  return assembleParsed(parsed.value, opts)
}

export async function assembleParsed(
  doc: Document,
  opts: PublishOptions,
  progress?: Progress,
): Promise<Result<Publication>> {
  const id = opts.instanceId ?? doc.revision
  const width = opts.width ?? DEFAULT_WIDTH
  const diagnostics = doc.diagnostics.map((d) => finding(doc, id, d))
  if (opts.strict && diagnostics.some((d) => d.severity === 'error'))
    return success({ width, roots: [], diagnostics, report: report(doc, id, diagnostics) })
  const built: (PreparedRoot | undefined)[] = []
  const queue = doc.roots.map((_, index) => index)
  while (queue.length) {
    const index = progress ? await progress.next(queue) : queue[0]
    if (opts.signal?.aborted) return cancelled()
    queue.splice(queue.indexOf(index), 1)
    const result = await buildRoot(doc, doc.roots[index], opts, diagnostics)
    if (opts.signal?.aborted) return cancelled()
    built[index] = result
    if (result) progress?.ready(index, result)
  }
  // Completion order never affects the published order.
  const roots = doc.roots.flatMap((_, index) => built[index] ?? [])
  diagnostics.sort((a, b) => (a.range?.start ?? 0) - (b.range?.start ?? 0))
  return success({ width, roots, diagnostics, report: report(doc, id, diagnostics) })
}

export async function prepareDocument(
  markdown: unknown,
  input: PublishOptions = {},
): Promise<Result<Publication>> {
  const checked = options(input, true)
  if (!checked.ok) return checked
  const result = await assemble(markdown, checked.value)
  if (checked.value.strict && result.ok && !result.value.report.valid)
    return { ok: false, diagnostics: result.value.diagnostics }
  return result
}
