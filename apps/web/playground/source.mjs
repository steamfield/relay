/** Load the compiler on demand and keep failures in the editor’s diagnostic format. */
export async function loadCompiler() {
  try {
    return { ok: true, value: await import('relay-diagrams/markdown') }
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

// A textarea exposes LF even when the document was CRLF. Splice only the changed portion.
export function preserveLines(previous, next) {
  const prior = normalize(previous)
  if (prior === previous) return next
  let start = 0
  while (start < prior.length && prior[start] === next[start]) start++
  let end = 0
  while (end < Math.min(prior.length, next.length) - start && prior.at(-1 - end) === next.at(-1 - end)) end++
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
    next.slice(start, next.length - end).replaceAll('\n', newline(previous)) +
    previous.slice(offset(prior.length - end))
  )
}

function classify(raw, { compileDocument }) {
  const markdown = { source: raw, prefix: '', kind: 'Markdown' }
  const eol = newline(raw)
  const prefix = '```mermaid' + eol
  const source = prefix + raw + (/[\r\n]$/.test(raw) ? '' : eol) + '```'
  // Plain mode asks Relay whether an unmarked fence belongs to it. An earlier closer belongs to Markdown.
  const parsed = compileDocument(source, { mode: 'plain' })
  const block = parsed.value?.blocks[0]
  if (!block || block.range.end !== source.length || block.disposition === 'preserve') return markdown
  // Mermaid can't read prose either, so prose is a syntax error on a line without any marks of a graph.
  const issue = parsed.value.diagnostics.find((item) => item.severity === 'error')
  const problem = issue ?? parsed.value.diagnostics[0]
  const line = normalize(source).split('\n')[(problem?.range?.line ?? 1) - 1]
  const prose = problem?.code === 'E_SYNTAX' && !/--|==>|-\.->|%%@|^\s*[^\s[\](){}]+[[({]/.test(line)
  if (!parsed.value.roots.length && prose) return markdown
  return { source, prefix, kind: 'Graph' }
}

/** Select a closed block in the exact document the reader displayed. */
export function scope(doc, index) {
  const block = doc.blocks[index]
  if (!block?.closed || !block.mapping.length) return
  return { doc, index, body: block.body }
}

/** Build the complete Markdown revision for this draft. */
export function proposal(compiler, raw, target) {
  if (!target) return { ok: true, value: classify(raw, compiler) }
  const { doc, index } = target
  const edit = compiler.editBlock(doc.markdown, doc, index, raw)
  if (!edit.ok) return edit
  return { ok: true, value: { source: edit.value, prefix: '', kind: 'View' } }
}

// Keep outer container prefixes when copying a quoted run. Preserve every intervening separator.
export function copyText(article, current, whole) {
  const { markdown, blocks } = article.document
  const { root, view } = current
  const start = (whole ? root.views[0] : view).fence.start
  const end = (whole ? root.views.at(-1) : view).fence.end
  const block = blocks.find((b) => b.range.start === start)
  const first = start - block.range.column + 1
  const source = markdown.slice(first, end)
  if (whole || /^[ \t]*%%@relay\b/m.test(block.body)) return source
  const last = block.mapping.at(-1)
  const cut = last.end + last.eol.length - first
  return source.slice(0, cut) + last.prefix + '%%@relay 1' + last.eol + source.slice(cut)
}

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
  const start = row.offset + row.synthetic + range.start - row.start - row.prefix.length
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

export function scopeReport(article, target) {
  const { report, document: doc } = article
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
