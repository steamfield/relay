import { failure, success, type Result } from '../contract.js'
import type { Document } from '../markdown/index.js'
import type { CheckedOptions } from '../publish/options.js'
import { analyze, DEFAULT_WIDTH, findings, options, report, type PublishOptions } from '../publish/checks.js'
import type { PreparedRoot, Progress, Publication } from '../publish/prepare.js'
import { prose } from './prose.mjs'

export interface Article extends Publication {
  html: string
  document: Document
}
export type ArticleOptions = Pick<PublishOptions, 'instanceId' | 'plain' | 'colors' | 'theme' | 'width' | 'signal'>

export async function renderMarkdown(
  markdown: unknown,
  input: ArticleOptions = {},
): Promise<Result<Article>> {
  const valid = options(input, true)
  if (!valid.ok) return valid
  if ('host' in valid.value || 'strict' in valid.value)
    return failure('E_INPUT', 'Invalid reader settings.', 'Use instanceId, theme, colors, width, plain or signal.')
  return render(markdown, valid.value)
}
export interface Pending {
  outline(html: string): void
  ready(index: number, root: PreparedRoot): void
  /** Roots the reader can currently see, in reading order. */
  visible(): readonly number[]
}

/** Yield between roots so a scroll or a cancellation is noticed before the next one starts. */
function turn() {
  return new Promise<void>((resolve) => {
    const { port1, port2 } = new MessageChannel()
    port1.onmessage = () => {
      port1.close()
      resolve()
    }
    port2.postMessage(null)
  })
}
function schedule(pending: Pending): Progress {
  return {
    ready: pending.ready,
    async next(remaining) {
      await turn()
      return pending.visible().find((index) => remaining.includes(index)) ?? remaining[0]
    },
  }
}
/** Render with the settings checked at the start of this article or reader session. */
export async function render(
  markdown: unknown,
  opts: CheckedOptions,
  pending?: Pending,
): Promise<Result<Article>> {
  const cancelled = () =>
    failure('E_CANCELLED', 'Article rendering cancelled.', 'Render the latest document.')
  if (opts.signal?.aborted) return cancelled()
  opts.plain ??= true
  const parsed = analyze(markdown, opts)
  if (!parsed.ok) return parsed
  const doc = parsed.value
  const id = opts.instanceId ?? doc.revision
  const diagnostics = findings(doc, id, opts.warnings)
  if (diagnostics.some((d) => d.code === 'E_LIMIT' && d.message.includes('32 KiB')))
    return { ok: false, diagnostics }
  try {
    let publication: Publication = {
      width: opts.width ?? DEFAULT_WIDTH,
      roots: [],
      diagnostics,
      report: report(doc, id, diagnostics),
    }
    if (doc.roots.length) {
      pending?.outline(prose(doc, doc.roots, diagnostics, opts.theme, true))
      const { assembleParsed } = await import('../publish/prepare.js')
      if (opts.signal?.aborted) return cancelled()
      const result = await assembleParsed(doc, opts, pending && schedule(pending))
      if (!result.ok) return result
      publication = result.value
    }
    return success({
      ...publication,
      document: doc,
      html: prose(doc, publication.roots, publication.diagnostics, opts.theme),
    })
  } catch (cause) {
    return failure('E_RUNTIME', 'Could not prepare the article.', 'Reload the local reader and retry.', {
      cause,
    })
  }
}
