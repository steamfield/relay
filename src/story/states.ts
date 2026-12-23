/**
 * The rules for where something is in a state diagram. The compiler, the drawing, the text version and the
 * check of a published page all read them here. A page loads this file only when it has a state story.
 */
import type { Edge, Group, Transfer, View } from '../contract.js'
import { groupsAround, partsWithin } from '../groups.js'
import type { Frame } from './sample.js'

type Graph = Pick<View, 'nodes' | 'groups' | 'edges'>
type Send = Pick<Transfer, 'from' | 'to' | 'key'>

/** Where something is between two phases. */
export interface Place {
  /** States, marks and composite states. A region or a join is never in it. */
  readonly now: ReadonlySet<string>
  /** By join, the links that something has come in by, and where from. */
  readonly arrived: ReadonlyMap<string, ReadonlyMap<string, string>>
}

/** Where something is at one instant, for the drawing and the words under the caption. */
export interface Whereabouts {
  /** States, marks and composite states where something is: the parts in source order, then the groups. */
  now: string[]
  /** Joins that something waits at. `of` is how many links lead there. */
  joins: { id: string; here: number; of: number }[]
  /** Links taken in this step so far, the ones being taken included. */
  taken: string[]
}

/** Before the first step nothing is anywhere. */
export const nowhere: Place = { now: new Set(), arrived: new Map() }

const markOf = ({ nodes }: Graph, id: string) => nodes.find((node) => node.id === id)?.mark
const isRegion = ({ groups }: Graph, id: string) => groups.some((group) => group.id === id && group.region)
const isIn = ({ groups }: Graph, id: string, group: string) => groupsAround(groups, id).includes(group)

/** The composite states around something, from the inside out. */
const compositesAround = (view: Graph, id: string) =>
  groupsAround(view.groups, id).filter((group) => !isRegion(view, group))

/** How many links lead to a join, and so how many have to arrive. */
const waitsFor = ({ edges }: Graph, join: string) => edges.filter((edge) => edge.to === join).length

/** Whether something can leave from here: it is here, or everything a join waits for is. */
export function canLeave(view: Graph, { now, arrived }: Place, from: string): boolean {
  if (markOf(view, from) !== 'join') return now.has(from)
  return arrived.get(from)?.size === waitsFor(view, from)
}

type Draft = { now: Set<string>; arrived: Map<string, Map<string, string>> }

const draftOf = ({ now, arrived }: Place): Draft => ({
  now: new Set(now),
  arrived: new Map([...arrived].map(([join, links]) => [join, new Map(links)])),
})

/** Ends a composite state with everything in it, and takes back what it sent to a join outside. */
function end(view: Graph, { now, arrived }: Draft, composite: string) {
  now.delete(composite)
  for (const id of partsWithin(view.groups, composite)) now.delete(id)
  for (const { id } of view.groups) if (isIn(view, id, composite)) now.delete(id)
  for (const [join, links] of arrived) {
    for (const [key, from] of links)
      if (isIn(view, join, composite) || isIn(view, from, composite)) links.delete(key)
    if (!links.size) arrived.delete(join)
  }
}

/**
 * Takes the senders of one phase away from where they were. Something between two states is in neither. What
 * goes to a join leaves the composite states around it current until the join is left.
 */
export function depart(view: Graph, place: Place, sends: readonly Send[]): Place {
  const next = draftOf(place)
  for (const { from, to } of sends) {
    if (view.groups.some((group) => group.id === from)) end(view, next, from)
    next.now.delete(from)
    if (markOf(view, from) === 'join') {
      const origins = [...next.arrived.get(from)?.values() ?? []]
      next.arrived.delete(from)
      for (const around of origins.flatMap((origin) => compositesAround(view, origin)))
        if (!isIn(view, from, around)) end(view, next, around)
    }
    if (markOf(view, to) === 'join') continue
    for (const around of compositesAround(view, from)) if (!isIn(view, to, around)) end(view, next, around)
  }
  return next
}

/** Starts what runs beside the target in each composite state that something has just entered. */
function start(view: Graph, { now }: Draft, entered: Set<string>, targets: string[]) {
  for (const composite of entered) {
    const regions = view.groups.filter((group) => group.region && group.parent === composite)
    for (const { id } of regions.length ? regions : [{ id: composite }]) {
      if (targets.some((target) => isIn(view, target, id))) continue
      for (const node of view.nodes) if (node.mark === 'start' && node.group === id) now.add(node.id)
    }
  }
}

/** Enters the composite states around each target, and a target that is one itself. */
function enter(view: Graph, next: Draft, targets: string[]) {
  const reached = targets.flatMap((target) => [...compositesAround(view, target), target])
  const entered = new Set(reached.filter((id) => view.groups.some((group) => group.id === id) && !next.now.has(id)))
  for (const id of entered) next.now.add(id)
  start(view, next, entered, targets)
}

/** Where something is before the first send of a story, which can leave from anywhere but a join. */
export function begin(view: Graph, from: string): Place {
  const next = draftOf(nowhere)
  if (markOf(view, from) === 'join') return next
  enter(view, next, [from])
  next.now.add(from)
  return next
}

/**
 * Puts what one phase sent where it was sent, after `depart` for the same phase. Entering a composite state
 * makes its starts current, in every region that nothing was sent into.
 */
export function arrive(view: Graph, place: Place, sends: readonly Send[]): Place {
  const next = draftOf(place)
  // A composite state that ended in this phase takes back what was on its way to a join outside.
  const landed = sends.filter(({ from, to }) => markOf(view, to) !== 'join' ||
    compositesAround(view, from).every((around) => isIn(view, to, around) || place.now.has(around)))
  enter(view, next, landed.map(({ to }) => to))
  for (const { from, to, key } of landed) {
    if (markOf(view, to) !== 'join') next.now.add(to)
    else next.arrived.set(to, (next.arrived.get(to) ?? new Map()).set(key, from))
  }
  return next
}

const along = ({ from, to, id }: Edge): Transfer =>
  ({ from, to, key: id, reverse: false, label: '', tone: '', length: 1 })

/** What moves on by itself: a split into all its branches, and a start that leads to one place. */
function unwritten(view: Graph, { now }: Place): Transfer[] {
  return view.nodes.flatMap(({ id, mark }) => {
    if (!now.has(id) || (mark !== 'fork' && mark !== 'start')) return []
    const links = view.edges.filter((edge) => edge.from === id)
    return mark === 'start' && links.length > 1 ? [] : links.map(along)
  })
}

/**
 * Lists the sends that follow a phase without the author writing them, one list for each phase.
 *
 * @param place - Where something is once the author's phase has arrived.
 * @param most - Splits that lead to each other never stop, so it gives up after one phase more than this.
 */
export function follow(view: Graph, place: Place, most: number): { phases: Transfer[][]; place: Place } {
  const phases: Transfer[][] = []
  for (let sends = unwritten(view, place); sends.length && phases.length <= most; sends = unwritten(view, place)) {
    phases.push(sends)
    place = arrive(view, depart(view, place, sends), sends)
  }
  return { phases, place }
}

/** Follows every send of the story up to one instant. A frame outside a story is nowhere. */
export function whereabouts(view: Pick<View, 'nodes' | 'groups' | 'edges' | 'story'>, frame: Pick<Frame, 'step' | 't'>): Whereabouts {
  let place: Place | undefined
  let taken: string[] = []
  const steps = frame.step === null ? [] : view.story?.steps ?? []
  for (const { id, timed } of steps.slice(0, steps.findIndex((step) => step.id === frame.step) + 1)) {
    taken = []
    for (const { arrive: arrival, transfers } of timed) {
      if (!transfers.length) continue
      place = depart(view, place ?? begin(view, transfers[0].from), transfers)
      taken.push(...transfers.map(({ key }) => key))
      if (id === frame.step && frame.t < arrival) break
      place = arrive(view, place, transfers)
    }
  }
  const { now, arrived } = place ?? nowhere
  return {
    now: [...view.nodes, ...view.groups].flatMap(({ id }: Pick<Group, 'id'>) => (now.has(id) ? [id] : [])),
    joins: view.nodes.flatMap(({ id }) => {
      const here = arrived.get(id)?.size
      return here ? [{ id, here, of: waitsFor(view, id) }] : []
    }),
    taken: [...new Set(taken)],
  }
}
