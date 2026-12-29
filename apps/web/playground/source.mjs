/** Load the compiler on demand and keep failures in the editor’s diagnostic format. */
export async function loadCompiler() {
  try {
    const [markdown, { parse }, { afterSequenceHeader, diagramType }] = await Promise.all([
      import('@steamfield/relay/markdown'),
      import('@steamfield/relay/source'),
      import('../../../dist/source/mermaid/header.js'),
    ])
    return { ok: true, value: { ...markdown, parse, afterSequenceHeader, diagramType } }
  } catch (cause) {
    return {
      ok: false,
      diagnostics: [{
        code: 'E_RUNTIME',
        severity: 'error',
        message: 'Could not load the diagram editor.',
        repair: 'Keep a copy of your text and reload the page to retry.',
        cause,
      }],
    }
  }
}

export const normalize = (text) => text.replace(/\r\n?/g, '\n')
const newline = (text) => text.match(/\r\n?|\n/)?.[0] ?? '\n'

/** Find the smallest single replacement between two textarea values. */
export function changedSpan(before, after) {
  let start = 0
  while (start < before.length && before[start] === after[start]) start++
  let end = 0
  while (end < Math.min(before.length, after.length) - start && before.at(-1 - end) === after.at(-1 - end)) end++
  return { start, end: before.length - end, text: after.slice(start, after.length - end) }
}

// A textarea exposes LF even when the document was CRLF. Splice only the changed portion.
export function preserveLines(previous, next) {
  const prior = normalize(previous)
  if (prior === previous) return next
  const { start, end, text } = changedSpan(prior, next)
  function offset(position) {
    let i = 0
    for (let n = 0; n < position; n++) {
      if (previous[i] === '\r' && previous[i + 1] === '\n') i++
      i++
    }
    return i
  }
  return (
    previous.slice(0, offset(start)) +
    text.replaceAll('\n', newline(previous)) +
    previous.slice(offset(end))
  )
}

function classify(raw, { compileDocument, diagramType, parse }) {
  const markdown = { source: raw, prefix: '', kind: 'Markdown' }
  const eol = newline(raw)
  const prefix = '```mermaid' + eol
  const source = prefix + raw + (/[\r\n]$/.test(raw) ? '' : eol) + '```'
  // Plain mode asks Relay whether an unmarked fence belongs to it. An earlier closer belongs to Markdown.
  const parsed = compileDocument(source, { mode: 'plain' })
  const block = parsed.value?.blocks[0]
  if (!block || block.range.end !== source.length) return markdown
  const graph = { source, prefix, kind: 'Graph' }
  if (block.disposition === 'preserve') {
    const problem = parse(raw).diagnostics?.[0]
    return problem?.code === 'E_UNSUPPORTED' ? graph : markdown
  }
  // Keep Markdown that discusses a flowchart, such as "graph theory is fun".
  if (parsed.value.roots.length) return graph
  const type = diagramType(block.body)
  if (type && type !== 'flowchart') return graph
  const issue = parsed.value.diagnostics.find((item) => item.severity === 'error')
  const problem = issue ?? parsed.value.diagnostics[0]
  const line = normalize(source).split('\n')[(problem?.range?.line ?? 1) - 1]
  const prose = problem?.code === 'E_SYNTAX' && !/--|==>|-\.->|%%@|^\s*[^\s[\](){}]+[[({]/.test(line)
  return prose ? markdown : graph
}

/** Select a fence or the lines of one embedded view in the displayed revision. */
export function scope(doc, index, path) {
  const block = doc.blocks[index]
  if (!block?.closed || !block.mapping.length) return
  const target = { doc, index, body: block.body, start: 0 }
  if (!path) return target
  const view = doc.roots.flatMap((root) => root.views)
    .find((item) => item.fence.start === block.range.start && item.path === path)
  if (!view) return
  if (view.range.start === view.fence.start) return target

  // View ranges omit whitespace. Include the full lines so indentation stays in the editor.
  const first = block.mapping.find((row) => row.line === view.range.line)
  const after = block.mapping.find((row) => row.line === view.range.endLine + 1)
  if (!first || !after) return
  const start = first.offset
  const end = after.offset - 1
  return { doc, index, path, start, end, body: block.body.slice(start, end) }
}

/** Build the complete Markdown revision for this draft. */
export function proposal(compiler, raw, target) {
  if (!target) return { ok: true, value: classify(raw, compiler) }
  const { doc, index, start, end } = target
  const body = doc.blocks[index].body
  const replacement = end === undefined ? raw : body.slice(0, start) + raw + body.slice(end)
  const edit = compiler.editBlock(doc.markdown, doc, index, replacement)
  if (!edit.ok) return edit
  return { ok: true, value: { source: edit.value, prefix: '', kind: 'View' } }
}

// Only a sequence needs the marker after its header, before the first message.
function markerEdit({ body, mapping }, { afterSequenceHeader, diagramType }) {
  const last = mapping.at(-1)
  if (diagramType(body) !== 'sequence')
    return { at: last.end + last.eol.length, text: last.prefix + '%%@relay 1' + last.eol }
  const offset = afterSequenceHeader(body)
  const row = mapping.findLast((line) => line.offset <= offset)
  const rest = body.slice(offset).split('\n', 1)[0].trim()
  return {
    at: row.start + row.prefix.length + offset - row.offset - row.synthetic,
    text: row.eol + row.prefix + '%%@relay 1' + (rest && row.eol + row.prefix),
  }
}

// Keep outer container prefixes when copying a quoted run. Preserve every intervening separator.
export function copyText(compiler, article, current, whole) {
  const { markdown, blocks } = article.document
  const { root, view } = current
  const start = (whole ? root.views[0] : view).fence.start
  const end = (whole ? root.views.at(-1) : view).fence.end
  const block = blocks.find((b) => b.range.start === start)
  const first = start - block.range.column + 1
  const source = markdown.slice(first, end)
  // Only a diagram on its own can be drawn without Relay's line. Connected fences all have it.
  if (/^[ \t]*%%@relay\b/m.test(block.body)) return source
  const { at, text } = markerEdit(block, compiler)
  return source.slice(0, at - first) + text + source.slice(at - first)
}

/** Map a document diagnostic into the visible editor, ignoring locations outside the draft. */
export function editorRange(draft, range) {
  if (!range) return
  const { target, source, prefix } = draft
  if (!target) {
    if (range.start < prefix.length) return
    const pos = (index) => normalize(source.slice(prefix.length, index)).length
    return { start: pos(range.start), end: pos(range.end) }
  }
  const block = draft.article?.document.blocks[target.index]
  const row = block?.mapping.find((line) => line.line === range.line)
  if (!row || range.start < row.start + row.prefix.length || range.end > row.end) return
  const start = row.offset + row.synthetic + range.start - row.start - row.prefix.length - target.start
  if (start < 0 || start + range.end - range.start > normalize(draft.raw).length) return
  return { start, end: start + range.end - range.start }
}

/** Offer a missing marker only after verifying the complete edit. */
export function markerRepair(compiler, draft, item) {
  if (item.message !== 'Relay command without a marker.' || !item.range) return
  const span = editorRange(draft, item.range)
  if (!span) return
  const raw = normalize(draft.raw)
  const start = raw.lastIndexOf('\n', span.start - 1) + 1
  const prefix = raw.slice(start, span.start)
  if (!/^[\t >]*$/.test(prefix)) return
  const insert = '%%@relay 1\n' + prefix
  const expected = raw.slice(span.start, span.end)
  if (!expected.startsWith('%%@')) return
  const next = raw.slice(0, span.start) + insert + raw.slice(span.start)
  const check = proposal(compiler, preserveLines(draft.raw, next), draft.target)
  if (!check.ok) return
  const doc = compiler.compileDocument(check.value.source)
  if (!doc.ok || affected(draft.target, doc.value, doc.value.diagnostics).some((d) => d.severity === 'error'))
    return
  return { expected, ...span, insert, revision: draft.article.document.revision }
}

// Only an unchanged diagnostic at the same relative span in an untouched fence may be set aside.
// A newly broken dependent view remains actionable, even when the current fence parsed correctly.
function affected(target, doc, findings) {
  if (!target) return findings
  const original = target.doc
  return findings.filter((issue) => {
    const at = issue.range?.start
    const index = doc.blocks.findIndex((b) => at >= b.range.start && at <= b.range.end)
    const old = original.blocks[index]
    if (!old || index === target.index || old.body !== doc.blocks[index].body) return true
    const delta = doc.blocks[index].range.start - old.range.start
    return !original.diagnostics.some(
      (prior) =>
        prior.code === issue.code &&
        prior.message === issue.message &&
        prior.severity === issue.severity &&
        prior.range?.start === at - delta &&
        prior.range?.end === issue.range.end - delta,
    )
  })
}

/** Report what the editor can draw and whether the current edit can be applied. */
export function scopeReport(article, target, compiler) {
  const { report, document: doc } = article
  if (!target && report.status === 'none') {
    for (const block of doc.blocks) {
      if (block.disposition !== 'preserve') continue
      const problem = compiler.parse(block.body).diagnostics?.[0]
      if (problem?.code === 'E_UNSUPPORTED') return { ...report, message: problem.message }
    }
  }
  if (!target) return report
  const diagnostics = affected(target, doc, report.diagnostics)
  const selected = doc.blocks[target.index]?.disposition === 'selected'
  const valid = selected && !diagnostics.some((item) => item.severity === 'error')
  const message = valid
    ? 'The selected diagram is valid.'
    : 'Repair this diagram and its dependent views before applying.'
  return {
    ...report,
    diagnostics,
    valid,
    message,
    status: valid ? 'valid' : selected || diagnostics.length ? 'invalid' : 'none',
  }
}
