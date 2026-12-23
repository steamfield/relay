/** Reads what comes before a flowchart's statements: configuration, the diagram type and the direction. */
import type { View } from '../../contract.js'
import { fail } from '../syntax.mjs'
import { withoutComments, type Locate, type Range } from './parse.js'

const directions = new Map<string, View['direction']>([
  ['LR', 'LR'],
  ['RL', 'RL'],
  ['TB', 'TB'],
  ['TD', 'TB'],
  ['BT', 'BT'],
])
const otherDiagram = /^(?:---$|sequenceDiagram\b|classDiagram\b|stateDiagram(?:-v2)?\b)/

/**
 * Refuses front matter, configuration and other diagram types. Mermaid's flowchart parser would call them
 * a mistake, or read them without a trace in its tree.
 *
 * @throws An error with a `diagnostic` at the first of them.
 */
export function refusePreamble(source: string, locate: Locate) {
  const configuration = /^[ \t]*(%%\{[^\n]*)/m.exec(source)
  if (configuration) {
    const start = configuration.index + configuration[0].indexOf('%')
    fail(
      'E_UNSUPPORTED',
      locate({ start, end: start + configuration[1].trimEnd().length }),
      'Mermaid configuration is outside the subset.',
      'Remove it or use Mermaid directly.',
    )
  }
  const code = withoutComments(source)
  const start = code.search(/\S/)
  const [first] = code.slice(start).split('\n', 1)
  if (otherDiagram.test(first.trimEnd()))
    fail(
      'E_UNSUPPORTED',
      locate({ start, end: start + first.trimEnd().length }),
      'Expected a flowchart header.',
      'Use flowchart LR or another supported direction.',
    )
}

/**
 * Reads the direction from the first line.
 *
 * @throws An error with a `diagnostic` when it's missing or Relay doesn't draw it.
 */
export function readDirection(source: string, header: Range, locate: Locate): View['direction'] {
  const written = source.slice(header.start, header.end)
  const name = /^(?:graph|flowchart)[ \t]+(LR|RL|TB|TD|BT)$/.exec(written)?.[1]
  const direction = name && directions.get(name)
  if (!direction)
    fail(
      'E_UNSUPPORTED',
      locate(header),
      'Expected a flowchart header.',
      'Use flowchart LR or another supported direction.',
    )
  return direction
}
