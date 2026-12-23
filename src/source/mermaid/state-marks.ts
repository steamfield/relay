/** Keeps a state diagram's marks distinct from state IDs, even when Mermaid merges the two. */
import type { StateNode, StateStmt } from '@mermaid-js/diagram-state/language'
import type { Mark, Part } from '../../contract.js'
import { markNames } from '../../state-words.js'
import { fail } from '../syntax.mjs'
import type { Graph } from './flowchart.js'

type Dot = Extract<Mark, 'start' | 'end'>

/** The level that owns each generated start or end ID. */
export type Dots = Map<string, string | undefined>

/** The ID of a start or end at the top level or inside a composite state. */
export function markId(mark: Dot, scope?: string): string {
  return mark + ' of ' + (scope ?? 'diagram')
}

/**
 * Records one start or end per level, even when several links use it.
 * @throws A positioned diagnostic when a group named diagram would share a mark with the top level.
 */
export function recordDot(graph: Graph, dots: Dots, side: Dot, scope?: string) {
  const id = markId(side, scope)
  if (dots.has(id) && dots.get(id) !== scope) {
    const group = graph.groups.find((group) => group.id === 'diagram')!
    fail(
      'E_UNSUPPORTED', group.idRange, 'This group and the diagram give two marks the same ID.',
      'Give the composite state another ID.',
    )
  }
  dots.set(id, scope)
  return id
}

/** What the model calls root_start or Shipping_end can also be an ordinary state with that ID. */
export function namedMark(kind: StateNode['kind'], { pseudo }: StateStmt) {
  if (kind === 'start' || kind === 'end') return pseudo
  if (kind === 'choice' || kind === 'fork' || kind === 'join') return kind
}

/** Gives a mark its fixed shape and spoken name. */
export function markFace(mark: Mark): Pick<Part, 'label' | 'shape' | 'mark'> {
  const shape = mark === 'choice' ? 'diamond' : mark === 'fork' || mark === 'join' ? 'square' : 'circle'
  return { mark, label: markNames[mark], shape }
}

/**
 * Points at the brackets of a mark that Mermaid draws as an ordinary state.
 *
 * @param declaredFirst - No earlier mention of the state chose its shape, so something written later replaced it.
 */
export function lostMark(source: string, { nameRange, range }: StateStmt, declaredFirst: boolean) {
  const start = range.end - source.slice(nameRange.end, range.end).trimStart().length
  const at = { start, end: range.end }
  if (declaredFirst) return {
    code: 'REPLACED_MARK',
    range: at,
    message: 'A description or states inside it turn this into an ordinary state.',
    repair: 'Remove them, or remove the brackets.',
  }
  return {
    code: 'LATE_MARK',
    range: at,
    message: 'Mermaid uses the first mention to choose the shape of a state.',
    repair: 'Move this declaration above the first link that names the state.',
  }
}

/**
 * A quoted declaration can give a state a name with spaces, including a mark's ID.
 * @throws A positioned diagnostic at a written ID that would hide a start or an end.
 */
export function checkMarkIds(graph: Graph, dots: Dots) {
  for (const { id, range } of graph.mentions)
    if (dots.has(id))
      fail('E_UNSUPPORTED', range, 'This ID also names a start or end mark.', 'Give the state another ID.')
}
