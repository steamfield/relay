/** Resolves the written group headers and members against Mermaid’s group model. */
import type { FlowModel, FlowSubgraph } from '@mermaid-js/diagram-flowchart/language'
import type { Diagnostic, Group, Span } from '../../contract.js'
import { groupsAround, partsWithin } from '../../groups.js'
import { issue } from '../diagnostic.mjs'
import { fail } from '../syntax.mjs'
import { readLabel } from './labels.js'
import type { Locate } from './parse.js'
import { readId, type Named } from './parts.js'

/** A group with the positions of its name and title, before a child view can attach. */
export type FlowGroup = Named & Omit<Group, 'inside'> & { generated?: true }

/**
 * A group can have an explicit ID, share its title as its ID, or take the ID Mermaid assigns it.
 * @throws A positioned diagnostic when the header lacks a usable name.
 */
export function readGroupHeader(
  { source, code, locate }: { source: string; code: string; locate: Locate },
  { range, name, title }: FlowSubgraph,
): FlowGroup {
  const prefix = title && code.slice(range.start, title.range.start)
  const bare = prefix && /^subgraph\s+$/.test(prefix)
  const before = prefix && /^(subgraph\s+)(\S+?)\s*\[\s*$/.exec(prefix)
  if (!title || (!bare && before?.[2] !== name)) {
    const row = locate(range)
    const header = source.slice(row.start, row.end).trimEnd()
    const rest = header.slice('subgraph'.length).trim()
    const start = rest ? row.start + header.lastIndexOf(rest) : row.start
    fail(
      'E_UNSUPPORTED',
      locate({ start, end: row.start + header.length }),
      'Expected a named group.',
      'Use subgraph id[Title] with a name for the group.',
    )
  }
  // Mermaid removes the quotes from a bare title but reports it as unquoted text.
  const quoted = bare && source[title.range.start] === '"'
  const label = quoted ? { ...title, type: 'string' as const } : title
  const { text, range: labelRange } = readLabel(label, 80, source, locate)
  if (!text) fail('E_UNSUPPORTED', labelRange, 'Relay can’t draw a group without a title.', 'Write a title.')
  const start = before ? range.start + before[1].length : labelRange.start
  const idRange = before ? locate({ start, end: start + name.length }) : labelRange
  const generated = !before && name !== title.text
  const id = generated ? name : readId(name, idRange, 'group', source, locate)
  const end = before ? code.indexOf(']', title.range.end) + 1 : title.range.end
  const header = locate({ start: range.start, end })
  return { id, label: text, nodes: [], idRange, labelRange, range: header, ...(generated && { generated: true }) }
}

/** The tree keeps the order and positions that the model drops. */
export interface GroupMentions {
  labels: Span[]
  members: { id: string; range: Span; group: string }[]
}

function ignored(ranges: Span[], message: string, repair: string): Diagnostic[] {
  if (!ranges.length) return []
  const lines = [...new Set(ranges.map(({ line }) => line))]
  const where = (lines.length === 1 ? 'line ' : 'lines ') + lines.join(', ')
  return [{ ...issue('W_IGNORED', message + ' on ' + where + '.', repair, ranges[0]), severity: 'warning' }]
}

/** A reference can put another group inside this one, but never a group that already encloses it. */
function parents(model: FlowModel, groups: FlowGroup[]) {
  for (const group of groups) {
    const members = model.subgraphs.find((g) => g.id === group.id)!.nodes
    const around = groupsAround(groups, group.id)
    for (const child of groups)
      if (child !== group && members.includes(child.id) && !around.includes(child.id)) child.parent = group.id
  }
  for (const group of groups)
    if (groupsAround(groups, group.id).length >= 4)
      fail('E_LIMIT', group.idRange, 'Groups can nest four levels deep.', 'Move this group up a level.')
}

/** A link that ends on the outline does not cross it, from either side. */
function directionOf(model: FlowModel, groups: FlowGroup[], id: string) {
  const dir = model.subgraphs.find((g) => g.id === id)!.dir
  if (!dir) return
  const within = (end: string) => groupsAround(groups, end).includes(id)
  const crosses = ({ start, end }: FlowModel['edges'][number]) =>
    start !== id && end !== id && within(start) !== within(end)
  if (model.edges.some(crosses)) return
  if (dir === 'TD') return 'TB'
  if (dir === 'LR' || dir === 'RL' || dir === 'TB' || dir === 'BT') return dir
}

/**
 * Puts each part in its group in source order, then checks the complete tree.
 * @throws A positioned diagnostic for a fifth level or an empty group.
 */
export function resolveGroups(
  model: FlowModel,
  groups: FlowGroup[],
  nodes: { id: string; group: string | null }[],
  { members, labels }: GroupMentions,
): Diagnostic[] {
  parents(model, groups)
  for (const group of groups) {
    const direct = model.subgraphs.find((g) => g.id === group.id)!.nodes
    const listed = members.filter((m) => m.group === group.id)
    group.nodes = [...new Set(listed.map((m) => m.id).filter((id) => direct.includes(id)))]
  }
  for (const node of nodes) node.group = groupsAround(groups, node.id)[0] ?? null
  const duplicates: Span[] = []
  for (const { id, range, group } of members)
    if (!groupsAround(groups, id).includes(group)) duplicates.push(range)

  // Report the empty child, even if it leaves the enclosing group empty too.
  for (const group of groups.toReversed()) {
    if (!partsWithin(groups, group.id).length)
      fail('E_UNSUPPORTED', group.idRange, 'Relay can’t draw an empty group.', 'Put a part in it, or remove it.')
    const direction = directionOf(model, groups, group.id)
    if (direction) group.direction = direction
  }
  return [
    ...ignored(labels, 'Relay ignores the group label', 'Edit the title on the subgraph line.'),
    ...ignored(duplicates, 'Relay ignores repeated membership', 'Keep the part in its first group.'),
  ]
}
