/** Compile local Markdown into revision-scoped, independent diagrams. */
import { createHash } from 'node:crypto'
import { blocks } from './markdown.mjs'
import { select } from './selection.mjs'
import { group } from './grouping.mjs'
import { issue, reject } from './diagnostic.mjs'

function validate(markdown, options) {
  if (typeof markdown !== 'string' || !markdown.trim() || !markdown.isWellFormed()) {
    reject(issue('E_INPUT', 'Expected nonempty Markdown.', 'Paste a complete UTF-8 document.'))
  }
  if (!options || typeof options !== 'object' || Array.isArray(options)) {
    reject(issue('E_INPUT', 'Invalid compiler options.', 'Use an options object.'))
  }
  const { mode = 'plain', host = 'markdown-it', strict = false } = options
  if (
    !['plain', 'marker', 'direct'].includes(mode) ||
    !['markdown-it', 'remark'].includes(host) ||
    typeof strict !== 'boolean'
  ) {
    reject(issue('E_INPUT', 'Invalid compiler options.', 'Use plain, marker or direct mode and a supported host.'))
  }
  if (Buffer.byteLength(markdown) > 2 * 1024 * 1024) {
    reject(issue('E_LIMIT', 'Document exceeds 2 MiB.', 'Divide the document into smaller articles.'))
  }
  return { host, mode, strict }
}

/** Return a stable identifier for exact source bytes. */
export const revisionOf = (source) => createHash('sha256').update(source).digest('hex')

/**
 * Compile the selected fences in source order. Isolate failed blocks in live mode.
 * @throws {SourceError} For invalid input, document limits, or the first strict failure.
 */
export function compileDocument(markdown, options = {}) {
  const { mode, host, strict } = validate(markdown, options)
  const diagnostics = []
  const report = (problem) => {
    if (strict && problem.severity === 'error') reject(problem)
    diagnostics.push(problem)
  }
  const records = []
  let count = 0
  for (const block of blocks(markdown, host, mode === 'direct')) {
    const selection = select(block, mode)
    if (selection && ++count > 50)
      reject(issue('E_LIMIT', 'More than 50 selected fences.', 'Divide the document.', block.range))
    records.push({ block, selection })
  }
  const roots = group(records, revisionOf(markdown), report, mode === 'direct')
  return { roots, diagnostics }
}
