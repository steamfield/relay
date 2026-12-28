/** Lays out the views of one root that readers can reach, and writes their HTML. */
import { join, parentOf } from '../paths.js'
import { relayColors, repainted } from '../color/author.js'
import { success, type Diagnostic, type Diagram, type Inside, type Result, type Span } from '../contract.js'
import { prepareFitted } from '../core/prepare.js'
import type { Fit } from '../layout/fit.js'
import type { Document, Root } from '../markdown/index.js'
import { encodeIndex, type ViewIndex } from '../payload/index.js'
import { figure } from '../render/figure.js'
import { paletteStyle } from '../color/variables.js'
import type { CheckedOptions } from './options.js'
import { DEFAULT_WIDTH, finding, type Finding } from './checks.js'
import { fitWarning } from './fit.js'
import { tiesText, type Ties } from './ties.js'
import { behindJobs } from '../render/behind.js'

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
  /** What the tasks of its plans say and lead to, to compare two builds by. Left out for none. */
  ties?: string
}

/** A root that has its layouts and its IDs, but no HTML yet. */
export interface ArrangedRoot {
  root: Root
  id: string
  /** The scenes as they were drawn. The author's palette isn't in them yet. */
  views: PreparedView[]
  /** Left out for a diagram on its own. */
  index?: ViewIndex
}

/**
 * Lays out one view at a time, the innermost first, so a view that fails is gone before its parent is measured.
 * @param errors - Gets every problem and all advice about how the drawings fit.
 * @returns Undefined when no view can be shown, or the build was cancelled.
 */
export async function arrange(
  doc: Document,
  root: Root,
  opts: CheckedOptions,
  errors: Finding[],
): Promise<ArrangedRoot | undefined> {
  const document = opts.instanceId ?? doc.revision
  const scope = opts.instanceId ? opts.instanceId + '-' + root.id : root.id
  const width = opts.width ?? DEFAULT_WIDTH
  const colors = opts.palette && { look: opts.look, palette: opts.palette, swatches: opts.swatches ?? relayColors.swatches }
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
  const index: ViewIndex = { version: 1, scope, views: [] }
  if (opts.palette) index.palette = opts.palette
  const reached = new Set<string>()
  for (const [i, view] of root.views.entries()) {
    const prepared = scenes.get(view.path)
    if (!prepared || (i && !reached.has(parentOf(view.path)))) continue
    const { scene, fit, notes } = prepared
    const id = root.index ? scope + '-v' + views.length : scope
    reached.add(view.path)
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
    views.push({ id, range: view.range, fence: view.fence, scene, fit, notes })
  }
  if (!views.length) return
  return { root, id: scope, views, ...(root.index && { index }) }
}

/**
 * Writes the HTML of an arranged root. A diagnostic has the range of the view that couldn't be written.
 * @param ties - Where its figures lead. Without them a task only says what it changes.
 */
export function write(
  { root, id, views, index }: ArrangedRoot,
  opts: CheckedOptions,
  ties?: Ties,
): Result<PreparedRoot> {
  const { palette, mode } = opts
  let html = ''
  for (const view of views) {
    const drawn = figure(repainted(view.scene, undefined, behindJobs).scene, view.id, mode, palette, !!index, ties?.get(view.scene.path))
    if (!drawn.ok) return at(view.range, drawn.diagnostics)
    html += drawn.value
  }
  if (index) {
    const encoded = encodeIndex(index)
    if (!encoded.ok) return at(views[0].range, encoded.diagnostics)
    const style = index.palette ? ` style="${paletteStyle(index.palette)}"` : ''
    html =
      `<section data-relay-root="${id}"${style}>` +
      html +
      '<script type="application/json" data-relay-index>' +
      encoded.value +
      '</script></section>'
  }
  const painted = palette
    ? views.map((view) => ({ ...view, scene: Object.freeze({ ...view.scene, palette }) }))
    : views
  const text = ties && tiesText(root, ties)
  return success({ id, path: root.path, views: painted, html, ...(text && { ties: text }) })
}

function at(range: Span, diagnostics: Diagnostic[]): Result<never> {
  return { ok: false, diagnostics: diagnostics.map((d) => ({ ...d, range })) }
}
