/** Splits the Relay commands from the graph, and joins what each half says. */
import { linkEnds, stateTargets } from '../groups.js'
import { fail } from './syntax.mjs'
import { parseCommands } from './commands.mjs'
import { diagramType } from './mermaid/preamble.js'
import { readSequence } from './mermaid/sequence.js'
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
 * @throws A positioned diagnostic for a missing command name.
 */
function commandRows(source) {
  return rowsOf(source).flatMap(({ row, range, span }) => {
    if (!row.startsWith('%%@')) return []
    const name = /^%%@([^ \t]+)/.exec(row)?.[1]
    if (!name) fail('E_SYNTAX', range, 'Missing Relay command name.', 'Put the command immediately after %%@.')
    return [{ row, name, range, span }]
  })
}

/** Says whether there is a story, before the commands are read. A flowchart with one has lower limits. */
const hasStep = (source) => rowsOf(source).some(({ row }) => /^%%@step(?![^ \t])/.test(row))

/** Checks that all the commands follow the last flowchart statement. */
function commandsAfterGraph(commands, { statements }) {
  if (!commands.length) return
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
}

/** A sequence can mix settings and participant declarations up to its first message. */
function sequenceCommands(commands, { edges, headerRange }) {
  const firstMessage = edges[0]?.range.start ?? Infinity
  for (const { name, range, span } of commands) {
    const at = span(3, name.length)
    if (['step', 'state', 'take', 'poster'].includes(name))
      fail('E_UNSUPPORTED', at, 'Relay can’t play a sequence yet.', 'Remove this command.')
    if (['send', 'then'].includes(name))
      fail('E_UNSUPPORTED', at, 'The messages already give the order.', 'Use one message per line.')
    if (['owner', 'rows'].includes(name))
      fail('E_UNSUPPORTED', at, 'A sequence can’t use %%@' + name + '.', 'Remove the command.')
    if (range.start < headerRange.start || range.start > firstMessage)
      fail(
        'E_SYNTAX',
        range,
        'Misplaced sequence setting.',
        'Put Relay settings after sequenceDiagram and before the first message.',
      )
  }
}

/** @throws A positioned diagnostic for the first malformed statement or broken reference. */
export function scan(source, type, outer = source) {
  const origin = { start: 0, end: 0, line: 1, column: 1, endColumn: 1 }
  if (typeof source !== 'string' || !source.trim())
    fail('E_INPUT', origin, 'Expected a graph string.', 'Provide a nonblank flowchart.')
  const sequence = (type ?? diagramType(source)) === 'sequence'
  const graph = sequence ? readSequence(source) : readFlowchart(source, { story: hasStep(outer) })
  const rows = commandRows(outer)
  if (graph.sequence) sequenceCommands(rows, graph)
  else commandsAfterGraph(rows, graph)
  const { edges, mentions, styles } = graph
  const commands = parseCommands(rows, stateTargets(graph), linkEnds(graph), edges, mentions, styles.classes)
  if (graph.sequence) graph.mentions.sort((a, b) => a.range.start - b.range.start)
  return { ...graph, ...commands }
}
