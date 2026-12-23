/** Structural identities belong to exactly one ordered, document-local run. */
import {
  byType,
  check,
  id,
  list,
  number,
  oneOf,
  optional,
  path,
  record,
  text,
  unique,
  type Rule,
} from './check.js'
import { sameInside, type Inside, type Part, type Group, type Edge, type View } from '../contract.js'
import { join, lastId, parentOf } from '../paths.js'
import type { Palette } from '../render/ink.js'
import { flowchartLimits, sequenceLimits, type Limits } from './limits.js'
import { palette } from './palette.js'
import { neighborsOf } from '../groups.js'
import { linkId } from '../links.js'

interface Entry {
  /** Left out for a flowchart. */
  type?: View['type']
  figureId: string
  path: string
  title: string
  /** `same` is the path of the original, on a part borrowed from an earlier view. A `note` isn't a part of the system. */
  nodes: (Pick<Part, 'id' | 'inside' | 'outside'> & { same?: string; note?: true })[]
  groups: Pick<Group, 'id' | 'nodes' | 'inside'>[]
  edges: Pick<Edge, 'id' | 'from' | 'to'>[]
}

export interface ViewIndex {
  version: 1
  scope: string
  palette?: Palette
  views: Entry[]
}

/**
 * A link's ID is on the wire only when it differs from the one its parts give it. Reading fills it in,
 * so nothing after this module has to know that.
 */
export function link<S extends Record<string, Rule<unknown>> & { from: Rule<string>; to: Rule<string> }>(
  fields: S,
) {
  const key = text(32768)
  const rule = record({ id: optional(key), ...fields })
  return (raw: unknown, at: string) => {
    const edge = rule(raw, at)
    const id = (edge.id as string | undefined) ?? key(linkId(edge.from, edge.to), at + '.id')
    check(!/\p{Cc}/u.test(id), at + '.id')
    return { ...edge, id }
  }
}

/** Drops each ID that reading would fill in again, so a page without named links publishes no IDs. */
export function withoutDerivedIds<E extends Pick<Edge, 'id' | 'from' | 'to'>>(edges: E[]) {
  return edges.map(({ id, ...edge }) => (id === linkId(edge.from, edge.to) ? edge : { id, ...edge }))
}

const mostInside = { flowchart: flowchartLimits.parts, sequence: sequenceLimits.links }
const opened = record({ type: oneOf('flowchart', 'sequence'), count: number(1, 100) })
/** What a part opens. A bare number counts the parts of a flowchart, and 0 is nothing. */
export const inside: Rule<Inside | null> = (raw, at) => {
  if (raw === null || raw === 0) return null
  const read = opened(typeof raw === 'number' ? { type: 'flowchart', count: raw } : raw, at)
  check(read.count <= mostInside[read.type], at)
  return read
}

/** Writes what a flowchart holds as a bare number, as pages did before other types could open. */
export const compactInside = <T extends { inside: Inside | null }>(targets: T[]) =>
  targets.map((target) => ({
    ...target,
    inside: !target.inside ? 0 : target.inside.type === 'flowchart' ? target.inside.count : target.inside,
  }))
/** Boolean fields never coerce numbers or strings. */
export const flag = oneOf(true, false)
const entryFields = (limits: Limits) => ({
  figureId: text(128),
  path,
  title: text(80),
  nodes: list(
    record({ id, inside, outside: flag, same: optional(path), note: optional(oneOf(true)) }),
    limits.parts,
    1,
  ),
  groups: list(record({ id, inside, nodes: list(id, limits.parts, 1) }), limits.groups),
  edges: list(link({ from: id, to: id }), limits.links),
})
const entry = byType<Entry>(
  {
    flowchart: record(entryFields(flowchartLimits)),
    sequence: record({ ...entryFields(sequenceLimits), type: oneOf('sequence') }),
  },
  'flowchart',
)
const schema = record({ version: oneOf(1), scope: text(124), palette: optional(palette), views: list(entry, 50, 1) })

/** Both wire formats carry the graph needed to resolve boundary and ownership relations. */
export function graph(view: Pick<Entry, 'nodes' | 'edges' | 'groups'>, at: string) {
  const nodes = unique(
    view.nodes.map((n) => n.id),
    at + '.nodes',
  )
  const members = unique(
    view.groups.flatMap((g) => g.nodes),
    at + '.groups',
  )
  unique([...nodes, ...view.groups.map((g) => g.id)], at + '.groups')
  check(
    [...members].every((n) => nodes.has(n)),
    at + '.groups',
  )
  unique(
    view.edges.map((e) => e.id),
    at + '.edges',
  )
  for (const { from, to } of view.edges) check(nodes.has(from) && nodes.has(to), at + '.edges')
}

function boundary(parent: Entry, target: string, at: string) {
  const group = parent.groups.find((g) => g.id === target)
  const node = parent.nodes.find((n) => n.id === target)
  check(group || (node && !node.outside), at, 'Invalid view destination.')
  return neighborsOf(parent, target)
}

/**
 * Whether a borrowed part's path can be its original: a part local to an earlier view of this run.
 * A view that failed to lay out isn't in the index, so a path into it can't be checked further.
 */
function isOriginal(target: string, earlier: Map<string, Entry>, index: ViewIndex) {
  const home = parentOf(target)
  if (!home || !earlier.size) return false
  if (!index.views.some((view) => view.path === home)) return home.startsWith(`${index.views[0].path}.`)
  const id = lastId(target)
  return !!earlier.get(home)?.nodes.some((node) => node.id === id && !node.outside)
}

/** Parents must precede children. A valid prefix chain therefore cannot form a cycle. */
export const indexRule: Rule<ViewIndex> = (input, at) => {
  const index = schema(input, at)
  check(/^[A-Za-z][\w-]*$/.test(index.scope), '$.scope')
  const visited = new Map<string, Entry>()
  const contents = new Map<string, Inside>()
  for (const [i, view] of index.views.entries()) {
    const here = '$.views[' + i + ']'
    graph(view, here)
    check(view.figureId === index.scope + '-v' + i, here + '.figureId', 'Foreign or reordered figure.')
    const home = parentOf(view.path)
    check((i === 0) === !home && !visited.has(view.path), here + '.path', 'Invalid view path.')
    const outside = new Set<string>()
    if (home) {
      const parent = visited.get(home)
      check(parent, here + '.path', 'Missing earlier parent.')
      for (const id of boundary(parent, lastId(view.path), here + '.path')) outside.add(id)
    }
    for (const node of view.nodes) {
      const borrowed = node.same !== undefined
      check(
        node.outside === (borrowed || outside.has(node.id)),
        here + '.nodes',
        'Incorrect boundary classification.',
      )
      check(
        !borrowed || (!outside.has(node.id) && isOriginal(node.same!, visited, index)),
        here + '.nodes',
        'Invalid borrowed part.',
      )
    }
    const count = view.nodes.filter((n) => !n.outside && !n.note).length
    check(count || !home, here + '.nodes', 'An interior needs a local part.')
    contents.set(view.path, view.type === 'sequence' ? { type: view.type, count: view.edges.length } : { type: 'flowchart', count })
    visited.set(view.path, view)
  }
  for (const view of index.views) {
    for (const target of [...view.groups, ...view.nodes])
      check(
        sameInside(target.inside, contents.get(join(view.path, target.id)) ?? null),
        '$.views',
        'Incorrect interior count.',
      )
  }
  return index
}
