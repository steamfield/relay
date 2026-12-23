/** Apply the host's ownership policy before surfacing graph diagnostics. */
import { scan } from './scanner.mjs'
import { issue } from './diagnostic.mjs'
import { project } from './graph.mjs'
import { isReserved } from './syntax.mjs'
import { readPath, segment } from '../paths.js'

const orphan = /^[ \t]*%%@(view|step|send|then|state|kind|poster|owner|summary|rows|subtitle|same)(?=\s|$)/m
const unportable = 'Use a plain graph label, or quote a rectangular label as a["team@dev"].'

function span(block, start, size) {
  const before = block.body.slice(0, start)
  return block.locate({
    line: before.split('\n').length,
    column: start - before.lastIndexOf('\n'),
    start,
    end: start + size,
  })
}

function compatibility(graph, block) {
  const unsupported = (range) =>
    issue('E_UNSUPPORTED', 'This label is outside portable Mermaid syntax.', unportable, block.locate(range))
  for (const node of graph.nodes) {
    if (node.labelRange && node.label.includes('@') && block.body[node.labelRange.start - 1] !== '"')
      return unsupported(node.labelRange)
  }
  for (const edge of graph.edges) {
    if (edge.label.includes('@')) return unsupported(edge.labelRange)
  }
  for (const group of graph.groups) {
    if (/[@()"]/.test(group.label)) return unsupported(group.labelRange)
  }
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

function scannerIssue(block, diagnostic) {
  const { range, message, code, repair, related } = diagnostic
  const location = block.locate(range)
  const problem = issue(code, message, repair, location, related && block.locate(related))
  // Enrich document diagnostics at a verified token. Keep the direct parser's v1 shape.
  if (block.marker && diagnostic.expected && location !== block.range)
    return { ...problem, expected: diagnostic.expected }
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
  if (!marked && mode !== 'direct' && (mode === 'marker' || !/^[ \t]*(?:flowchart|graph)(?=\s|$)/m.test(body)))
    return null
  if (body.length > 32768 || new TextEncoder().encode(body).length > 32768)
    return { problem: issue('E_LIMIT', 'Block exceeds 32 KiB.', 'Split the explanation.', range) }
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
    const graph = scan(body)
    problem = compatibility(graph, block)
    if (!problem) {
      const view = project(graph, block)
      problem = standalone(view, mode)
      if (!problem) return { view }
    }
  } catch (error) {
    if (!error.diagnostic?.range) throw error
    problem = scannerIssue(block, error.diagnostic)
  }
  if (problem.code === 'E_UNSUPPORTED' && mode === 'plain' && !marked) problem.severity = 'warning'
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
  if (!names || names.length < 2 || names.some(({ id }) => isReserved(id))) return
  return {
    path: names.map(({ id }) => segment(id)).join('.'),
    pathRange: span(block, block.body.indexOf(written, commands[1].start), written.length),
  }
}
