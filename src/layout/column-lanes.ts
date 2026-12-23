/** Puts the parts of a column in order, and shares its links out over the lanes beside them. */
import type { Group, Part, View } from '../contract.js'
import { groupsAround } from '../groups.js'
import type { MeasuredEdge } from './own-group.js'
import { channelCost } from './stack.mjs'

/** The parts in order, with the top and the bottom of every group. A place is an index in this list. */
export type Item = { type: 'part'; node: Part } | { type: 'open' | 'close'; group: Group }

/** A link between two places. `offset` is how far its lane is from the first one on that side. */
export interface Span {
  edge: MeasuredEdge
  start: number
  end: number
  /** The link goes down. */
  forward: boolean
  lane: number
  offset: number
  /** Its text goes on the outside of its lane. */
  outsideLabel?: boolean
}

/** How closely to pack a drawing. */
export interface Packing {
  /** Between two lanes. */
  pitch: number
  /** Between the parts and the first lane. */
  first: number
  /** Give the text of each lane a column of its own. */
  spread?: boolean
  /** More room between parts, for link text of several lines. */
  apart?: number
  /**
   * Which links to keep on the right: the ones with text, so that only one side needs room for it, or all of
   * them, so that long headings have the left to themselves. Then a link into a group goes around too.
   */
  onRight?: 'text' | 'all'
  /** Let a link leave the group that holds both of its ends. */
  loose?: boolean
  /** Let a word of a name break when the column is too narrow for it. */
  split?: boolean
}

/** Between a link and the text beside it, on both sides of the text. */
const labelRoom = 14

/** Puts everything in a group together, at each level, where its first part would be. */
export function inOrder({ groups }: View, ranked: Part[]): Item[] {
  const children = new Map<string | undefined, (Part | Group)[]>()
  const seen = new Set<Group>()
  function add(child: Part | Group, parent: string | undefined) {
    if (!children.has(parent)) children.set(parent, [])
    children.get(parent)!.push(child)
  }
  for (const node of ranked) {
    let child: Part | Group = node
    for (const id of groupsAround(groups, node.id)) {
      add(child, id)
      const group: Group = groups.find((other) => other.id === id)!
      if (seen.has(group)) break
      seen.add(group)
      child = group
      if (group.parent === undefined) add(group, undefined)
    }
    if (child === node && !groupsAround(groups, node.id).length) add(node, undefined)
  }
  function items(parent: string | undefined): Item[] {
    return (children.get(parent) ?? []).flatMap((child): Item[] =>
      'nodes' in child
        ? [{ type: 'open', group: child }, ...items(child.id), { type: 'close', group: child }]
        : [{ type: 'part', node: child }],
    )
  }
  return items(undefined)
}

/** The first and the last place of every part and group. */
export function placesOf(items: Item[]) {
  const places = new Map<string, { top: number; bottom: number }>()
  for (const [i, item] of items.entries()) {
    if (item.type === 'part') places.set(item.node.id, { top: i, bottom: i })
    else if (item.type === 'open') places.set(item.group.id, { top: i, bottom: i })
    else places.get(item.group.id)!.bottom = i
  }
  return places
}

export type Places = ReturnType<typeof placesOf>

export function spanOf(edge: MeasuredEdge, places: Places): Span {
  const from = places.get(edge.from)!
  const to = places.get(edge.to)!
  const forward = from.bottom < to.top
  const [upper, lower] = forward ? [from, to] : [to, from]
  return { edge, start: upper.bottom, end: lower.top, forward, lane: 0, offset: 0 }
}

/** Splits the links into the ones that run straight down and the ones in lanes on each side. */
export function distribute(spans: Span[], items: Item[], onRight: Packing['onRight']) {
  const isPart = (place: number) => items[place].type === 'part'
  let count = 0
  const partsBefore = items.map((_, i) => (isPart(i) ? count++ : count))
  const direct: Span[] = []
  const sides: [Span[], Span[]] = [[], []]
  for (const span of spans.toSorted((a, b) => b.end - b.start - (a.end - a.start))) {
    const { start, end, forward } = span
    const between = start === end ? 0 : partsBefore[end] - partsBefore[start] - Number(isPart(start))
    const onlyParts = isPart(start) && isPart(end)
    const taken = direct.some((other) => other.start === start && other.end === end)
    const enters = onRight === 'all' && items.slice(start + 1, end).some(({ type }) => type === 'open')
    if (start !== end && !between && (!onlyParts || (forward && !taken && !enters))) {
      direct.push(span)
      continue
    }
    span.outsideLabel = !between
    const cheaper = channelCost(sides[0], span) > channelCost(sides[1], span)
    const right = onRight === 'all' || (onRight && span.edge.text) || cheaper
    sides[right ? 1 : 0].push(span)
  }
  return { direct, sides }
}

/** How far from the parts the last lane on a side is, and the text beside the lanes. */
export interface Reach {
  lanes: number
  text: number
}

/** Gives every link on a side a lane, and says how far the lanes and their text reach. */
export function allocate(
  side: Span[],
  isGroup: (place: number) => boolean,
  { pitch, first, spread }: Packing,
): Reach {
  const lanes: Span[][] = []
  // A link that ends on a group has to come down on its outline, so it gets a lane near the parts.
  // When text has columns of its own, the lanes without any come before them.
  const rank = ({ start, end, edge }: Span) => (isGroup(start) || isGroup(end) ? 0 : spread && edge.text ? 2 : 1)
  for (const span of side.toReversed().sort((a, b) => rank(a) - rank(b))) {
    const free = lanes.findIndex((lane) => lane.every((l) => l.end < span.start || span.end < l.start))
    span.lane = free < 0 ? lanes.length : free
    lanes[span.lane] ??= []
    lanes[span.lane].push(span)
  }
  const textIn = ({ edge }: Span) => (edge.text ? edge.text.w + labelRoom : 0)
  const room = (spans: Span[]) => Math.max(0, ...spans.map(textIn))
  let offset = first
  for (const [i, lane] of lanes.entries()) {
    if (i) offset += pitch + (spread ? room(lanes[i - 1]) : 0)
    for (const span of lane) span.offset = offset
  }
  if (!lanes.length) return { lanes: 0, text: 0 }
  return { lanes: offset, text: offset + room(spread ? lanes.at(-1)! : side) }
}
