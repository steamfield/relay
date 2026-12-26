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
import {
  sameInside,
  type DiagramType,
  type Edge,
  type Group,
  type Inside,
  type Part,
  type PictureName,
  type View,
} from '../contract.js'
import { join, lastId, parentOf } from '../paths.js'
import { shareParts } from '../parts.js'
import type { Palette } from '../color/ink.js'
import {
  classLimits,
  erLimits,
  flowchartLimits,
  ganttLimits,
  groupLevels,
  longLabel,
  pictureLimits,
  sequenceLimits,
  stateLimits,
  type Limits,
} from '../limits.js'
import { palette } from './palette.js'
import { groupsAround, neighborsOf, partsWithin } from '../groups.js'
import { linkId } from '../links.js'

interface Entry {
  /** Left out for a flowchart. */
  type?: View['type']
  /** What a picture is called. No other type has one. */
  name?: PictureName
  figureId: string
  path: string
  title: string
  /** `same` is the path of the original, on a part borrowed from an earlier view. A `note` isn't a part of the system. */
  nodes: (Pick<Part, 'id' | 'inside' | 'outside' | 'self'> & { same?: string; note?: true; mark?: true })[]
  groups: Pick<Group, 'id' | 'nodes' | 'parent' | 'inside'>[]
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

const limitsOf: Record<DiagramType, Limits> = {
  flowchart: flowchartLimits,
  sequence: sequenceLimits,
  state: stateLimits,
  er: erLimits,
  class: classLimits,
  gantt: ganttLimits,
  picture: pictureLimits,
}
const types = Object.keys(limitsOf) as DiagramType[]
/** How much a view can say it holds: messages in a sequence, and otherwise its parts without notes and marks. */
const mostInside = (type: DiagramType) => {
  const { links, parts, marks = 0 } = limitsOf[type]
  return type === 'sequence' ? links : parts - marks
}
const pictureName = oneOf('Pie chart', 'Chart', 'Mindmap', 'Timeline', 'Git graph')
const opened = record({ type: oneOf(...types), count: number(1, 100), name: optional(pictureName) })
/** What a part opens. A bare number counts the parts of a flowchart, and 0 is nothing. */
export const inside: Rule<Inside | null> = (raw, at) => {
  if (raw === null || raw === 0) return null
  const read = opened(typeof raw === 'number' ? { type: 'flowchart', count: raw } : raw, at)
  check(read.count <= mostInside(read.type) && !read.name === (read.type !== 'picture'), at)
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
/** A mark that is left out when it doesn't apply. */
export const mark = optional(oneOf(true))
const entryFields = (limits: Limits, type: DiagramType) => ({
  figureId: text(128),
  path,
  title: text(longLabel),
  nodes: list(
    record({
      id,
      inside,
      outside: flag,
      self: mark,
      ...(type !== 'gantt' && type !== 'picture' && { same: optional(path), ...(type !== 'er' && { note: mark }) }),
      ...(type === 'state' && { mark }),
    }),
    limits.parts,
    1,
  ),
  groups: list(
    record({ id, inside, nodes: list(id, limits.parts), ...(limits.nestedGroups && { parent: optional(id) }) }),
    limits.groups,
  ),
  // What waits for what in a plan isn't drawn, so the index leaves it out.
  edges: list(link({ from: id, to: id }), type === 'gantt' ? 0 : limits.links),
  ...(type !== 'flowchart' && { type: oneOf(type) }),
  ...(type === 'picture' && { name: pictureName }),
})
const entry = byType<Entry>(
  Object.fromEntries(types.map((type) => [type, record(entryFields(limitsOf[type], type))])),
  'flowchart',
)
const schema = record({ version: oneOf(1), scope: text(124), palette: optional(palette), views: list(entry, 50, 1) })

/** Groups form a tree of limited depth, and each holds a part at some level. */
function checkNesting(groups: Entry['groups'], at: string) {
  const ids = new Set(groups.map((group) => group.id))
  for (const { id, parent } of groups) {
    const around = groupsAround(groups, id)
    check((parent === undefined || ids.has(parent)) && !around.includes(id), at)
    check(around.length < groupLevels, at)
    check(partsWithin(groups, id).length, at)
  }
}

/** In these views notes and marks have their own limit and never stand for a neighbor. */
const hasMarks = (type: View['type']): type is 'state' | 'class' => type === 'state' || type === 'class'

/** Both wire formats carry the graph needed to resolve boundary and ownership relations. */
export function graph(view: Entry | View, at: string) {
  if (view.type === 'picture') check(view.nodes[0].id === 'picture' && !view.nodes[0].inside, at + '.nodes')
  if (hasMarks(view.type)) {
    const marks = view.nodes.filter((n) =>
      n.mark || ('shape' in n ? n.shape === 'note' || (view.type === 'class' && n.shape === 'round') : n.note),
    ).length
    const parts = view.nodes.length - marks
    check(parts > 0 && parts <= mostInside(view.type) && marks <= limitsOf[view.type].marks!, at + '.nodes')
  }
  const nodes = unique(
    view.nodes.map((n) => n.id),
    at + '.nodes',
  )
  const members = unique(
    view.groups.flatMap((g) => g.nodes),
    at + '.groups',
  )
  const targets = unique([...nodes, ...view.groups.map((g) => g.id)], at + '.groups')
  check(
    [...members].every((n) => nodes.has(n)),
    at + '.groups',
  )
  checkNesting(view.groups, at + '.groups')
  unique(
    view.edges.map((e) => e.id),
    at + '.edges',
  )
  // A message ends on a participant. A link can also end on a group, but only a state diagram joins one to
  // itself.
  const ends = view.type === 'sequence' ? nodes : targets
  for (const { from, to } of view.edges)
    check(ends.has(from) && ends.has(to) && (from !== to || nodes.has(from) || view.type === 'state'), at + '.edges')
}

function boundary(parent: Entry, view: Entry, at: string) {
  const target = lastId(view.path)
  const group = parent.groups.find((g) => g.id === target)
  const node = parent.nodes.find((n) => n.id === target)
  const local = node && !node.outside && !node.self && !node.mark && !node.note
  check((group && parent.type !== 'gantt') || local, at, 'Invalid view destination.')
  if (shareParts(parent.type ?? 'flowchart', view.type ?? 'flowchart')) return neighborsOf(parent, target)
}

/** Whether a participant is what its view opens: that part, that group or anything in it. */
function isOpened(parent: Entry, view: Entry, id: string) {
  const target = lastId(view.path)
  return id === target || groupsAround(parent.groups, id).includes(target)
}

/** What the part that opens a view has to say is in it. */
function contentsOf({ type, name, nodes, edges }: Entry): Inside {
  if (type === 'sequence') return { type, count: edges.length }
  const count = nodes.filter((node) => !node.outside && !node.note && !node.mark).length
  return { type: type ?? 'flowchart', count, name }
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
  const view = earlier.get(home)
  return view?.type !== 'gantt' && view?.type !== 'picture' && view?.nodes.some((node) =>
    node.id === id && !node.outside && !node.self && !node.mark && !(hasMarks(view.type) && node.note))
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
    const parent = visited.get(home)
    check(!home || parent, here + '.path', 'Missing earlier parent.')
    const outside = parent && boundary(parent, view, here + '.path')
    for (const node of view.nodes) {
      const note = hasMarks(view.type) && node.note
      if (note) check(!node.mark && !node.outside, here + '.nodes')
      const borrowed = node.same !== undefined
      const neighbor = !!outside?.has(node.id)
      check(
        node.outside === (borrowed || (!node.mark && !note && neighbor)),
        here + '.nodes',
        'Incorrect boundary classification.',
      )
      check(
        !borrowed || (!node.mark && !neighbor && node.same !== view.path && isOriginal(node.same!, visited, index)),
        here + '.nodes',
        'Invalid borrowed part.',
      )
      const opened = view.type === 'sequence' && !node.outside && outside && isOpened(parent!, view, node.id)
      check(!node.self === !opened, here + '.nodes', 'Invalid opened part.')
    }
    const held = contentsOf(view)
    check(held.count || !home, here + '.nodes', 'An interior needs a local part.')
    contents.set(view.path, held)
    visited.set(view.path, view)
  }
  for (const view of index.views) {
    for (const target of [...view.groups, ...view.nodes])
      check(
        sameInside(target.inside, contents.get(join(view.path, target.id))),
        '$.views',
        'Incorrect interior count.',
      )
  }
  return index
}
