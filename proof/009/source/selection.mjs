/** Apply the host's ownership policy before surfacing graph diagnostics. */
import { scan } from '../../../experiments/003/scanner.mjs'
import { issue } from './diagnostic.mjs'
import { project } from './graph.mjs'

const orphan = /^[ \t]*%%@(view|step|send|then|state|kind|poster|owner|summary|rows|subtitle)(?=\s|$)/m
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
    if (node.label.includes('@') && block.body[node.labelRange.start - 1] !== '"')
      return unsupported(node.labelRange)
  }
  for (const edge of graph.edges) {
    if (edge.label.includes('@')) return unsupported(edge.labelRange)
  }
  for (const group of graph.groups) {
    if (/[@()"]/.test(group.label)) return unsupported(group.labelRange)
  }
}

function scannerIssue(block, diagnostic) {
  const { range, message, code, repair, related } = diagnostic
  const location = block.locate(range)
  const rest = block.body.slice(range.start, range.end)
  if (
    message === 'Expected a spaced directed connector.' &&
    /^\s*(?:-->|==>|-\.->)(?:\|[^|]*\|)?[ \t]*[A-Za-z]/.test(rest)
  ) {
    return issue('E_UNSUPPORTED', 'Use spaces around connectors.', 'Write a --> b.', location)
  }
  if (message === 'Unexpected delimiter in link label.' && rest.includes('"')) {
    return issue('E_UNSUPPORTED', 'Quoted edge labels are outside the portable subset.', unportable, location)
  }
  return issue(code, message, repair, location, related && block.locate(related))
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
  if (!block.closed)
    return {
      problem: issue('E_SYNTAX', 'Unclosed mermaid fence.', 'Close the fence with the opening delimiter.', range),
    }
  if (block.control)
    return {
      problem: issue('E_SYNTAX', 'Unexpected control character.', 'Remove the null character.', block.control),
    }
  let graph, problem
  try {
    graph = scan(body)
    problem = compatibility(graph, block)
  } catch (error) {
    if (!error.diagnostic?.range) throw error
    problem = scannerIssue(block, error.diagnostic)
  }
  if (!problem) return { view: project(graph, block) }
  if (problem.code === 'E_UNSUPPORTED' && mode === 'plain' && !marked) problem.severity = 'warning'
  return { problem }
}

/** Retain only a unique, complete child declaration immediately following a valid marker. */
export function childDeclaration(block) {
  const commands = [...block.body.matchAll(/^[ \t]*%%@[^\n]*/gm)].map((m) => ({
    text: m[0].trim(),
    start: m.index,
  }))
  if (!/^%%@relay[ \t]+1$/.test(commands[0]?.text)) return
  if (commands.filter((c) => /^%%@view(?=\s|$)/.test(c.text)).length !== 1) return
  const path = commands[1]?.text.match(/^%%@view[ \t]+([A-Za-z]\w*(?:\.[A-Za-z]\w*)+)$/)?.[1]
  if (!path || path.split('.').some((p) => ['end', 'subgraph', 'graph', 'flowchart', 'direction'].includes(p)))
    return
  return { path, pathRange: span(block, block.body.indexOf(path, commands[1].start), path.length) }
}
