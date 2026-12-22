import { failure, success, type Result } from '../contract.js'
import type { Document } from '../markdown/index.js'
import { analyze, finding, options, report, type PublishOptions } from '../publish/checks.js'
import type { Publication } from '../publish/prepare.js'
import { prose } from './prose.mjs'

export interface Article extends Publication {
  html: string
  document: Document
}
export type ArticleOptions = Pick<PublishOptions, 'instanceId' | 'plainFlowcharts' | 'theme' | 'signal'>

export async function renderMarkdown(
  markdown: unknown,
  input: ArticleOptions = {},
): Promise<Result<Article>> {
  return render(markdown, input)
}
export async function render(
  markdown: unknown,
  input: ArticleOptions,
  pending?: (html: string) => void,
): Promise<Result<Article>> {
  const valid = options(input, true)
  if (!valid.ok) return valid
  const opts = valid.value
  if (opts.host !== undefined || opts.strict !== undefined)
    return failure('E_INPUT', 'Invalid reader settings.', 'Use instanceId, theme, plainFlowcharts or signal.')
  const cancelled = () =>
    failure('E_CANCELLED', 'Article rendering cancelled.', 'Render the latest document.')
  if (opts.signal?.aborted) return cancelled()
  opts.plainFlowcharts ??= true
  const parsed = analyze(markdown, opts)
  if (!parsed.ok) return parsed
  const doc = parsed.value
  const id = opts.instanceId ?? doc.revision
  const diagnostics = doc.diagnostics.map((d) => finding(doc, id, d))
  if (diagnostics.some((d) => d.code === 'E_LIMIT' && d.message.includes('32 KiB')))
    return { ok: false, diagnostics }
  try {
    let publication: Publication = { roots: [], diagnostics, report: report(doc, id, diagnostics) }
    if (doc.roots.length) {
      pending?.(prose(doc, doc.roots, diagnostics, true))
      const { assembleParsed } = await import('../publish/prepare.js')
      if (opts.signal?.aborted) return cancelled()
      const result = await assembleParsed(doc, opts)
      if (!result.ok) return result
      publication = result.value
    }
    return success({
      ...publication,
      document: doc,
      html: prose(doc, publication.roots, publication.diagnostics),
    })
  } catch (cause) {
    return failure('E_RUNTIME', 'Could not prepare the article.', 'Reload the local reader and retry.', {
      cause,
    })
  }
}
