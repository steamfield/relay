/** Scan the supported Mermaid subset one line at a time, preserving raw offsets. */
import { id, plain, fail } from './syntax.mjs'
import { parseCommands } from './commands.mjs'
import { scanChain } from './chain.mjs'
import { graphId } from './names.mjs'
function commandLine(line) {
  return /^[ \t]*%%@([^ \t\r\n]+)(?=[ \t\r\n]|$)/.exec(line)
}

/** @throws A positioned diagnostic for the first malformed statement or broken reference. */
export function scan(source) {
  const origin = { start: 0, end: 0, line: 1, column: 1, endColumn: 1 }
  if (typeof source !== 'string' || !source.trim())
    fail('E_INPUT', origin, 'Expected a graph string.', 'Provide a nonblank flowchart.')
  const nodes = new Map()
  const groups = new Map()
  const edges = []
  const commandRows = []
  const links = new Map()
  const mentions = []
  let direction
  let group
  let groupRange
  let headerRange
  let offset = 0
  let lineNumber = 0
  for (const original of source.split('\n')) {
    const lineStart = offset
    offset += original.length + 1
    lineNumber++
    const line = original.replace(/\r$/, '')
    const row = line.trim()
    const leading = line.length - line.trimStart().length
    const range = (at = 0, size = row.length - at) => ({
      start: lineStart + leading + at,
      end: lineStart + leading + at + size,
      line: lineNumber,
      column: leading + at + 1,
      endColumn: leading + at + size + 1,
    })
    if (!row) continue
    if (row.startsWith('%%{'))
      fail(
        'E_UNSUPPORTED',
        range(),
        'Mermaid configuration is outside the subset.',
        'Remove it or use Mermaid directly.',
      )
    if (row.startsWith('%%@')) {
      const name = commandLine(row)?.[1]
      if (!name)
        fail('E_SYNTAX', range(), 'Missing Relay command name.', 'Put the command immediately after %%@.')
      if (!direction || group)
        fail('E_SYNTAX', range(), 'Command before graph completion.', 'Put Relay commands after the graph.')
      commandRows.push({ row, name, range: range(), span: rangeForLine(range, lineNumber) })
      continue
    }
    if (row.startsWith('%%')) continue
    if (!direction) {
      const match = /^(?:graph|flowchart)[ \t]+(LR|RL|TB|TD|BT)$/.exec(row)
      if (!match) {
        const unsupported = /^(?:---$|sequenceDiagram\b|classDiagram\b|stateDiagram(?:-v2)?\b)/.test(row)
        fail(
          unsupported ? 'E_UNSUPPORTED' : 'E_SYNTAX',
          range(),
          'Expected a flowchart header.',
          'Use flowchart LR or another supported direction.',
        )
      }
      direction = match[1] === 'TD' ? 'TB' : match[1]
      headerRange = range()
      continue
    }
    if (commandRows.length)
      fail('E_SYNTAX', range(), 'Graph resumes after commands.', 'Move the statement above %%@relay.')
    if (row === 'end') {
      if (!group) fail('E_SYNTAX', range(), 'Unexpected end.', 'Remove end or add a subgraph.')
      if (!group.nodes.length) fail('E_SYNTAX', range(), 'Empty group.', 'Declare at least one member.')
      group = undefined
      continue
    }
    if (/^subgraph(?:[ \t]|$)/.test(row)) {
      const match = new RegExp('^subgraph[ \\t]+(' + id + ')\\[([^\\[\\]]+)\\]$').exec(row)
      if (group || !match)
        fail(
          'E_UNSUPPORTED',
          range(),
          'Expected a single-level named group.',
          'Use subgraph id[Title] with no nesting.',
        )
      const idPosition = row.indexOf(match[1], 8)
      const nameRange = range(idPosition, match[1].length)
      const name = graphId(match[1], nameRange, 'group', source)
      const prior = groups.get(name) ?? nodes.get(name)
      if (prior) fail('E_CONFLICT', nameRange, 'Group ID already used.', 'Rename this group.', prior.idRange)
      const labelRange = range(idPosition + name.length + 1, match[2].length)
      group = {
        id: name,
        label: plain(match[2], labelRange, 80),
        nodes: [],
        idRange: nameRange,
        labelRange,
        range: range(),
      }
      groupRange = range()
      groups.set(name, group)
      mentions.push({ id: name, range: nameRange })
      if (groups.size > 6) fail('E_LIMIT', range(), 'Too many groups.', 'Split the explanation.')
      continue
    }
    if (
      /^(?:classDef|class|style|linkStyle|click|direction)(?:[ \t]|$)/.test(row) &&
      !/^[A-Za-z]+(?:[ \t]+(?:-->|-\.->|==>)|$)/.test(row)
    ) {
      fail(
        'E_UNSUPPORTED',
        range(),
        'Mermaid graph feature is outside the subset.',
        'Remove the rule or use Mermaid directly.',
      )
    }

    scanChain(row, range, group, { nodes, groups, links, edges, mentions, source })
  }
  if (group) fail('E_SYNTAX', groupRange, 'Group has no end.', 'Add end after its members.')
  if (!nodes.size) fail('E_SYNTAX', headerRange ?? origin, 'Graph has no nodes.', 'Declare a node.')
  for (const node of nodes.values())
    if (!node.labelRange && node.label.length > 80)
      fail(
        'E_LIMIT',
        node.idRange,
        'The node title exceeds 80 code points.',
        'Give the node a shorter explicit label.',
      )
  const story = parseCommands(commandRows, nodes, links, mentions)
  return {
    direction,
    headerRange,
    nodes: [...nodes.values()],
    groups: [...groups.values()],
    edges,
    mentions,
    ...story,
  }
}

// Capture the original coordinates before the scanner moves to the next line.
function rangeForLine(range, line) {
  const { start, column } = range(0, 0)
  return (at, size) => ({
    start: start + at,
    end: start + at + size,
    line,
    column: column + at,
    endColumn: column + at + size,
  })
}
