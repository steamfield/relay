/** Prepares every diagram of a document in turn, and collects what went wrong. */
import { failure, success, type Result } from '../contract.js'
import type { Document } from '../markdown/index.js'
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
import { arrange, write, type PreparedRoot } from './root.js'

export type { PreparedRoot, PreparedView } from './root.js'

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
    const arranged = await arrange(doc, doc.roots[index], opts, diagnostics)
    if (opts.signal?.aborted) return cancelled()
    if (!arranged) continue
    const result = write(arranged, opts)
    if (!result.ok) {
      diagnostics.push(...result.diagnostics.map((d) => finding(doc, id, d, 'render')))
      continue
    }
    built[index] = result.value
    progress?.ready(index, result.value)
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
