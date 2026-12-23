/** Apply the host's ownership policy before surfacing graph diagnostics. */
import { scan } from './scanner.mjs'
import { issue } from './diagnostic.mjs'
import { project } from './graph.mjs'
import { diagramType } from './mermaid/preamble.js'
import { readPath, segment } from '../paths.js'

const orphan = /^[ \t]*%%@(view|step|take|send|then|state|kind|poster|owner|summary|rows|subtitle|same)(?=\s|$)/m

function span(block, start, size) {
  const before = block.body.slice(0, start)
  return block.locate({
    line: before.split('\n').length,
    column: start - before.lastIndexOf('\n'),
    start,
    end: start + size,
  })
}

/** Only a view inside another one has earlier views to borrow a part from. */
function standalone(view, mode) {
  if (mode !== 'direct' && view.path.includes('.')) return
  const borrowed = view.actions.find((action) => action.name === 'same')
  return (
    borrowed &&
    issue(
      'E_REFERENCE',
      'There is no earlier view to take this part from.',
      'Use %%@same only in a view inside another diagram of the same document.',
      borrowed.argumentRanges[1],
    )
  )
}

/** In a document, a view inside a part has the part's name, so a title of its own is left out. */
function titledByParent(view) {
  if (!view.path.includes('.') || !view.title) return view
  const warning = issue(
    'W_IGNORED',
    'This view is titled by the part it opens.',
    'Remove the title from the front matter.',
    view.pathRange,
  )
  return { ...view, warnings: [...view.warnings, { ...warning, severity: 'warning' }] }
}

function scannerIssue(block, diagnostic) {
  const { range, message, code, repair, related } = diagnostic
  const location = block.locate(range)
  const problem = issue(code, message, repair, location, related && block.locate(related))
  // A choice is only safe to apply at an exact token.
  if (diagnostic.expected && location !== block.range) return { ...problem, expected: diagnostic.expected }
  return problem
}

/** Return a working view, a positioned diagnostic, or null for a host-owned block. */
export function select(block, mode) {
  const { body, range } = block
  const marked = /^[ \t]*%%@relay(?=\s|$)/m.test(body)
  const missing = !marked && body.match(orphan)
  if (missing) {
    const at = missing.index + missing[0].indexOf('%')
    return {
      problem: issue(
        'E_SYNTAX',
        'Relay command without a marker.',
        'Insert %%@relay 1 before the commands.',
        span(block, at, 3 + missing[1].length),
      ),
    }
  }
  if (!marked && mode === 'marker') return null
  const fallback = mode === 'plain' && !marked
  const type = fallback ? diagramType(body) : undefined
  if (fallback && !type) return null
  if (body.length > 32768 || new TextEncoder().encode(body).length > 32768) {
    const problem = issue('E_LIMIT', 'Block exceeds 32 KiB.', 'Split the explanation.', range)
    if (fallback) problem.severity = 'warning'
    return { problem }
  }
  if (!block.closed)
    return {
      problem: issue('E_SYNTAX', 'Unclosed mermaid fence.', 'Close the fence with the opening delimiter.', range),
    }
  if (block.control)
    return {
      problem: issue('E_SYNTAX', 'Unexpected control character.', 'Remove the null character.', block.control),
    }
  let problem
  try {
    const view = project(scan(body, type), block)
    problem = standalone(view, mode)
    if (!problem) return { view: mode === 'direct' ? view : titledByParent(view) }
  } catch (error) {
    if (!error.diagnostic?.range) throw error
    problem = scannerIssue(block, error.diagnostic)
  }
  if (fallback && ['E_UNSUPPORTED', 'E_LIMIT'].includes(problem.code)) problem.severity = 'warning'
  return { problem }
}

/** Retain only a unique, complete child declaration immediately following a valid marker. */
export function childDeclaration(block) {
  if (block.body.length > 32768) return
  const commands = [...block.body.matchAll(/^[ \t]*%%@[^\n]*/gm)].map((m) => ({
    text: m[0].trim(),
    start: m.index,
  }))
  if (!/^%%@relay[ \t]+1$/.test(commands[0]?.text)) return
  if (commands.filter((c) => /^%%@view(?=\s|$)/.test(c.text)).length !== 1) return
  const written = commands[1]?.text.match(/^%%@view[ \t]+(.+)$/)?.[1] ?? ''
  const names = readPath(written)
  if (!names || names.length < 2) return
  return {
    path: names.map(({ id }) => segment(id)).join('.'),
    pathRange: span(block, block.body.indexOf(written, commands[1].start), written.length),
  }
}
