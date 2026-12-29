/** Prepares every diagram of a document in turn, and collects what went wrong. */
import { failure, success, type Diagnostic, type Result } from '../contract.js'
import { skippedIn, type Document, type Root, type Skipped } from '../markdown/index.js'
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
import { brokenLinks, mayHaveTies, tiesBetween } from './ties.js'
import { arrange, write, type ArrangedRoot, type PreparedRoot } from './root.js'

export type { PreparedRoot, PreparedView } from './root.js'

export interface Publication {
  /** The column, in CSS pixels, that wide drawings were composed for. */
  width: number
  roots: PreparedRoot[]
  diagnostics: Finding[]
  /** The Mermaid fences without a drawing, in source order. */
  skipped: Skipped[]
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

/** A strict build rejects malformed input before scheduling any layouts. */
export async function assemble(markdown: unknown, opts: CheckedOptions): Promise<Result<Publication>> {
  if (opts.signal?.aborted) return cancelled()
  const parsed = analyze(markdown, opts)
  if (!parsed.ok) return parsed
  return assembleParsed(parsed.value, opts)
}

interface Built {
  arranged: ArrangedRoot
  prepared: PreparedRoot
}

/**
 * Writes the roots with links again, now that every figure has its address. Nothing is laid out twice.
 * A root that can't be written again keeps its first HTML, so links to its figures still work.
 * @param stopped - The path of the view that couldn't be written, for every root that lost all its HTML to it.
 */
function addLinks(
  doc: Document, built: Map<Root, Built>, stopped: ReadonlyMap<Root, string>, opts: CheckedOptions,
): Diagnostic[] {
  const written = new Map(
    [...built].map(([root, { prepared }]) => [root, new Map(prepared.views.map(({ id, scene }) => [scene.path, id]))]),
  )
  const tied = tiesBetween(doc, written)
  const problems = brokenLinks(doc, tied, written, stopped)
  for (const [root, ties] of tied) {
    const { arranged } = built.get(root)!
    const result = write(arranged, opts, ties)
    if (result.ok) built.set(root, { arranged, prepared: result.value })
    else problems.push(...result.diagnostics)
  }
  return problems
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
    return success({ width, roots: [], diagnostics, skipped: skippedIn(doc, diagnostics), report: report(doc, id, diagnostics) })
  const built = new Map<Root, Built>()
  const stopped = new Map<Root, string>()
  const queue = doc.roots.map((_, index) => index)
  while (queue.length) {
    const index = progress ? await progress.next(queue) : queue[0]
    if (opts.signal?.aborted) return cancelled()
    queue.splice(queue.indexOf(index), 1)
    const root = doc.roots[index]
    const arranged = await arrange(doc, root, opts, diagnostics)
    if (opts.signal?.aborted) return cancelled()
    if (!arranged) continue
    const result = write(arranged, opts)
    if (!result.ok) {
      diagnostics.push(...result.diagnostics.map((d) => finding(doc, id, d, 'render')))
      const { range } = result.diagnostics[0]
      stopped.set(root, arranged.views.find((view) => view.range === range)!.scene.path)
      continue
    }
    built.set(root, { arranged, prepared: result.value })
    progress?.ready(index, result.value)
  }
  if (mayHaveTies(doc)) {
    if (opts.signal?.aborted) return cancelled()
    diagnostics.push(...addLinks(doc, built, stopped, opts).map((d) => finding(doc, id, d, 'render')))
  }
  // Completion order never affects the published order.
  const roots = doc.roots.flatMap((root) => built.get(root)?.prepared ?? [])
  diagnostics.sort((a, b) => (a.range?.start ?? 0) - (b.range?.start ?? 0))
  const skipped = skippedIn(doc, diagnostics)
  return success({ width, roots, diagnostics, skipped, report: report(doc, id, diagnostics, roots.length) })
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
