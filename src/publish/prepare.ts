/** Prepares each view and publishes only destinations that readers can reach. */
import { join, parentOf } from '../paths.js'
import { relayColors, repainted } from '../color/author.js'
import { failure, success, type Diagram, type Inside, type Result, type Span } from '../contract.js'
import { prepareFitted } from '../core/prepare.js'
import type { Fit } from '../layout/fit.js'
import type { Document, Root } from '../markdown/index.js'
import { encodeIndex, type ViewIndex } from '../payload/index.js'
import { figure } from '../render/figure.js'
import { paletteStyle } from '../color/variables.js'
import type { CheckedOptions } from './options.js'
import {
  analyze,
  DEFAULT_WIDTH,
  finding,
  findings,
  options,
  report,
  type Finding,
  type PublishOptions,
  type ValidationReport,
} from './checks.js'
import { fitWarning } from './fit.js'

export interface PreparedView {
  id: string
  /** Where the view's own source is. */
  range: Span
  /** The whole fence around it. The same as `range`, unless the view is written inside another one. */
  fence: Span
  scene: Diagram
  /** How the wide drawing sits in the column it was composed for. */
  fit: Fit
  /** What the author might want to know that isn't a problem, one sentence each. */
  notes: string[]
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

/** Compile one view at a time. Remove failed destinations before measuring their parent. */
async function buildRoot(doc: Document, root: Root, opts: CheckedOptions, errors: Finding[]) {
  const document = opts.instanceId ?? doc.revision
  const scope = opts.instanceId ? opts.instanceId + '-' + root.id : root.id
  const width = opts.width ?? DEFAULT_WIDTH
  const colors = opts.palette && { palette: opts.palette, swatches: opts.swatches ?? relayColors.swatches }
  const scenes = new Map<string, Pick<PreparedView, 'scene' | 'fit' | 'notes'>>()
  for (const view of [...root.views].reverse()) {
    if (opts.signal?.aborted) return
    const prune = <T extends { inside: Inside | null; id: string }>(part: T) =>
      part.inside && !scenes.has(join(view.path, part.id)) ? { ...part, inside: null } : part
    const prepared = await prepareFitted(
      { ...view, nodes: view.nodes.map(prune), groups: view.groups.map(prune) },
      width,
      colors,
    )
    if (prepared.ok) {
      const { scene, fit, notes, warnings } = prepared.value
      scenes.set(view.path, { scene, fit, notes: [...view.notes, ...notes] })
      for (const warning of warnings) errors.push(finding(doc, document, warning, 'render'))
    } else
      for (const d of prepared.diagnostics)
        errors.push(finding(doc, document, { ...d, range: d.range ?? view.range }, 'layout'))
  }

  const views: PreparedView[] = []
  const figures: string[] = []
  const index: ViewIndex = { version: 1, scope, views: [] }
  if (root.index && opts.palette) index.palette = opts.palette
  const emitted = new Set<string>()
  for (const [i, view] of root.views.entries()) {
    const prepared = scenes.get(view.path)
    if (!prepared || (i && !emitted.has(parentOf(view.path)))) continue
    const { scene, fit, notes } = prepared
    const id = root.index ? scope + '-v' + views.length : scope
    const html = figure(repainted(scene).scene, id, opts.theme, opts.palette, !!root.index)
    if (!html.ok) {
      for (const d of html.diagnostics)
        errors.push(finding(doc, document, { ...d, range: view.range }, 'render'))
      return
    }
    emitted.add(view.path)
    // A view nobody can see gets no advice about its shape. A reader would find it on the empty fence.
    const warning = fitWarning(view, fit, width)
    if (warning) errors.push(finding(doc, document, warning, 'layout'))
    if (root.index) {
      const entry = root.index.views[i]
      index.views.push({
        ...entry,
        figureId: id,
        nodes: entry.nodes.map((n, j) => ({ ...n, inside: scene.nodes[j].inside })),
        groups: entry.groups.map((g, j) => ({ ...g, inside: scene.groups[j].inside })),
      })
    }
    const drawing = opts.palette ? Object.freeze({ ...scene, palette: opts.palette }) : scene
    views.push({ id, range: view.range, fence: view.fence, scene: drawing, fit, notes })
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
    const style = index.palette ? ` style="${paletteStyle(index.palette)}"` : ''
    html =
      `<section data-relay-root="${scope}"${style}>` +
      html +
      '<script type="application/json" data-relay-index>' +
      encoded.value +
      '</script></section>'
  }
  return { id: scope, path: root.path, views, html }
}

/** A strict build rejects malformed input before scheduling any layouts. */
export async function assemble(markdown: unknown, opts: CheckedOptions): Promise<Result<Publication>> {
  if (opts.signal?.aborted) return cancelled()
  const parsed = analyze(markdown, opts)
  if (!parsed.ok) return parsed
  return assembleParsed(parsed.value, opts)
}

export async function assembleParsed(
  doc: Document,
  opts: CheckedOptions,
  progress?: Progress,
): Promise<Result<Publication>> {
  const id = opts.instanceId ?? doc.revision
  const width = opts.width ?? DEFAULT_WIDTH
  const diagnostics = findings(doc, id, opts.warnings)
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
