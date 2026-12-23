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
 * @throws A positioned diagnostic for a command inside the graph, or a statement after a command.
 */
function commandsAfterGraph(source, { statements }) {
  const commands = rowsOf(source).flatMap(({ row, range, span }) => {
    if (!row.startsWith('%%@')) return []
    const name = /^%%@([^ \t]+)/.exec(row)?.[1]
    if (!name) fail('E_SYNTAX', range, 'Missing Relay command name.', 'Put the command immediately after %%@.')
    return [{ row, name, range, span }]
  })
  if (!commands.length) return commands
  const [{ range: first }] = commands
  const before = statements.filter(({ range }) => range.start < first.start)
  if (!before.length || before.at(-1).end > first.start)
    fail('E_SYNTAX', first, 'Command before graph completion.', 'Put Relay commands after the graph.')
  if (before.length < statements.length)
    fail(
      'E_SYNTAX',
      statements[before.length].range,
      'Graph resumes after commands.',
      'Move the statement above %%@relay.',
    )
  return commands
}

/** @throws A positioned diagnostic for the first malformed statement or broken reference. */
export function scan(source) {
  const origin = { start: 0, end: 0, line: 1, column: 1, endColumn: 1 }
  if (typeof source !== 'string' || !source.trim())
    fail('E_INPUT', origin, 'Expected a graph string.', 'Provide a nonblank flowchart.')
  const graph = readFlowchart(source)
  const rows = commandsAfterGraph(source, graph)
  const nodes = new Map(graph.nodes.map((node) => [node.id, node]))
  return { ...graph, ...parseCommands(rows, nodes, graph.edges, graph.mentions) }
}
