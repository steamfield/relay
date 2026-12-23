/** Splits the Relay commands from the graph, and joins what each half says. */
import { fail } from './syntax.mjs'
import { parseCommands } from './commands.mjs'
import { readFlowchart } from './mermaid/flowchart.js'

/** Lists each line that holds more than blanks, with a `span` for any part of it. */
function rowsOf(source) {
  let offset = 0
  return source.split('\n').flatMap((line, index) => {
    const row = line.trim()
    const leading = line.length - line.trimStart().length
    const start = offset + leading
    offset += line.length + 1
    const span = (at, size) => ({
      start: start + at,
      end: start + at + size,
      line: index + 1,
      column: leading + at + 1,
      endColumn: leading + at + size + 1,
    })
    return row ? [{ row, range: span(0, row.length), span }] : []
  })
}

/**
 * Finds the `%%@` lines.
 * @throws A positioned diagnostic for a command inside the graph, or a graph line after a command.
 */
function commandsAfterGraph(source) {
  const commands = []
  let started = false
  let inGroup = false
  for (const { row, range, span } of rowsOf(source)) {
    if (row.startsWith('%%@')) {
      const name = /^%%@([^ \t]+)/.exec(row)?.[1]
      if (!name) fail('E_SYNTAX', range, 'Missing Relay command name.', 'Put the command immediately after %%@.')
      if (!started || inGroup)
        fail('E_SYNTAX', range, 'Command before graph completion.', 'Put Relay commands after the graph.')
      commands.push({ row, name, range, span })
      continue
    }
    if (row.startsWith('%%')) continue
    if (commands.length)
      fail('E_SYNTAX', range, 'Graph resumes after commands.', 'Move the statement above %%@relay.')
    started = true
    if (/^subgraph(?:[ \t]|$)/.test(row)) inGroup = true
    if (row === 'end') inGroup = false
  }
  return commands
}

/** @throws A positioned diagnostic for the first malformed statement or broken reference. */
export function scan(source) {
  const origin = { start: 0, end: 0, line: 1, column: 1, endColumn: 1 }
  if (typeof source !== 'string' || !source.trim())
    fail('E_INPUT', origin, 'Expected a graph string.', 'Provide a nonblank flowchart.')
  const rows = commandsAfterGraph(source)
  const graph = readFlowchart(source)
  const nodes = new Map(graph.nodes.map((node) => [node.id, node]))
  return { ...graph, ...parseCommands(rows, nodes, graph.edges, graph.mentions) }
}
