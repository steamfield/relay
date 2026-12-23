/** Names the regions and marks of a state diagram without reusing an author's IDs. */
import type { StateModel, StateNode, StateRegionNode, StateStmt } from '@mermaid-js/diagram-state/language'
import type { Group, Mark, Part } from '../../contract.js'
import { markNames, regionLabel } from '../../state-words.js'
import { fail } from '../syntax.mjs'
import type { Locate } from './parse.js'
import { checkCount } from './reading.js'
import type { StateGraph } from './state.js'

type Region = Pick<Group, 'id' | 'direction'> & { parent: string; region: NonNullable<Group['region']> }

/** Renumbers occupied regions and gives each state its final parent before the first link can name it. */
export function stateScopes({ regions, states }: StateModel) {
  const occupied = new Set(states.map(({ parent }) => parent))
  const filled = regions.filter(({ id }) => occupied.has(id))
  const parents = new Map<string, string>()
  const byAst = new Map<string, Region>()
  for (const item of filled) {
    const { parent, dir, ast } = item
    const together = filled.filter((region) => region.parent === parent)
    if (together.length === 1) {
      parents.set(item.id, parent)
      continue
    }
    const index = together.indexOf(item) + 1
    const id = parent + ' region ' + index
    parents.set(item.id, id)
    byAst.set(ast, { id, parent, direction: dir, region: { index, count: together.length } })
  }
  const byId = new Map<string, StateNode>()
  for (const state of states) {
    const parent = state.parent && parents.get(state.parent)
    byId.set(state.id, parent ? { ...state, parent } : state)
  }
  return { states: byId, regions: byAst }
}

/**
 * Adds one occupied region to the groups, at the place it occurs in its parent's body.
 * @throws A positioned diagnostic if it exceeds the group limit.
 */
export function addRegion(
  graph: StateGraph, regions: Map<string, Region>, statement: StateRegionNode, locate: Locate, limit: number,
) {
  const group = regions.get(statement.id)
  if (!group) return
  const idRange = locate(statement.range)
  checkCount(graph.groups.length + 1, limit, 'groups', idRange)
  graph.groups.push({
    ...group, idRange, range: idRange, nodes: [], label: regionLabel(group.region),
  })
  return group.id
}

/**
 * A block can be written again without a region in it, and a state in there would be in none of them.
 * @throws A positioned diagnostic at the first state beside the regions of its composite state.
 */
export function checkRegions({ nodes, groups }: StateGraph) {
  const split = new Set(groups.filter(({ region }) => region).map(({ parent }) => parent))
  const beside = nodes.find(({ group, attached }) => group && !attached && split.has(group)) ??
    groups.find(({ parent, region }) => parent && !region && split.has(parent))
  if (beside)
    fail(
      'E_UNSUPPORTED', beside.idRange, 'This is in a composite state with regions, but in none of them.',
      'Move it into the block with the regions, on one side of a --.',
    )
}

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
export function recordDot(graph: StateGraph, dots: Dots, side: Dot, scope?: string) {
  const group = graph.groups.find((group) => group.id === scope)
  const name = group?.region ? group.parent + ' ' + group.region.index : scope
  const id = markId(side, name)
  if (dots.has(id) && dots.get(id) !== scope) {
    const group = graph.groups.find((group) => group.id === (name ?? 'diagram'))!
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
 * @throws A positioned diagnostic at a written ID that would hide a mark, note or region.
 */
export function checkGeneratedIds(graph: StateGraph, dots: Dots) {
  const generated = new Set(dots.keys())
  for (const group of graph.groups) if (group.region) generated.add(group.id)
  for (const node of graph.nodes) if (node.attached) generated.add(node.id)
  for (const { id, range } of graph.mentions)
    if (generated.has(id))
      fail('E_UNSUPPORTED', range, 'Relay needs this ID for a mark, region or note.', 'Give the state another ID.')
}
