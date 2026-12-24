/** Splits the Relay commands from the graph, and joins what each half says. */
import { linkEnds, stateTargets } from '../groups.js'
import { fail } from './syntax.mjs'
import { sequenceCommands } from './sequence-commands.js'
import { parseCommands } from './commands.mjs'
import { refusePictureCommand, refuseStillCommand } from './still-commands.js'
import { stateCommands } from './state-commands.js'
import { diagramType } from './mermaid/header.js'
import { readSequence } from './mermaid/sequence.js'
import { readFlowchart } from './mermaid/flowchart.js'
import { readState } from './mermaid/state.js'
import { readEr } from './mermaid/er.js'
import { readClass } from './mermaid/class.js'
import { readGantt } from './mermaid/gantt.js'
import { readPicture } from './mermaid/pictures/index.js'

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

/** Checks that all the commands follow the last diagram statement. */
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

/** @throws A positioned diagnostic for the first malformed statement or broken reference. */
export function scan(source, type, outer = source) {
  const origin = { start: 0, end: 0, line: 1, column: 1, endColumn: 1 }
  if (typeof source !== 'string' || !source.trim())
    fail('E_INPUT', origin, 'Expected a graph string.', 'Provide a nonblank flowchart.')
  const readers = {
    sequence: readSequence, state: readState, er: readEr, class: readClass, gantt: readGantt, picture: readPicture,
  }
  const read = readers[type ?? diagramType(source)] ?? readFlowchart
  const graph = read(source, { story: hasStep(outer) })
  const rows = commandRows(outer)
  if (graph.sequence) {
    const commands = sequenceCommands(rows, graph)
    graph.mentions.sort((a, b) => a.range.start - b.range.start)
    return { ...graph, ...commands }
  }
  const plan = graph.type === 'gantt'
  const { picture } = graph
  const chart = plan ? 'gantt' : picture?.kind
  if (chart && rows[0]?.range.start < graph.headerRange.start)
    fail('E_SYNTAX', rows[0].range, 'Command before the chart.', 'Put Relay commands after ' + chart + '.')
  if (!chart) commandsAfterGraph(rows, graph)
  const { edges, mentions, styles } = graph
  const states = graph.type === 'state' ? stateCommands(graph) : undefined
  const targets = stateTargets(graph)
  if (graph.type === 'class')
    for (const node of graph.nodes) if (node.shape !== 'square') targets.delete(node.id)
  if (plan)
    for (const node of graph.nodes) if (!node.declared) targets.delete(node.id)
  const refuseStill = plan || graph.type === 'er' || graph.type === 'class' ? refuseStillCommand : undefined
  const commands = parseCommands(
    rows, targets, linkEnds(graph), edges, mentions, styles.classes, false, states,
    picture ? refusePictureCommand : refuseStill, graph.idRepair, !!chart,
  )
  if (plan) mentions.sort((a, b) => a.range.start - b.range.start)
  return { ...graph, ...commands, ...(states && { steps: states.play(commands.steps) }) }
}
