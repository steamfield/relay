/** Writes the text version of a state diagram's story, and which parts a phone shows in each step. */
import { oneLine, type Diagram, type Part, type Step, type View } from '../contract.js'
import { groupsAround, partsWithin } from '../groups.js'
import { joined } from '../sentences.js'
import { markMeanings, markNames } from '../state-words.js'
import { focusAreas } from './account.js'
import { nowWords, stateNames } from './state-names.js'
import { travels, whereabouts, type Place, type Travel } from './states.js'

/** Names states, starts and ends. A choice, a split and a join have no name of their own. */
function spoken(view: View) {
  const names = stateNames(view)
  const isRegion = (id: string) => view.groups.some((group) => group.id === id && group.region)
  return ({ id, mark }: Pick<Part, 'id' | 'mark'>) => {
    if (!mark) return names.get(id)!
    if (mark !== 'start' && mark !== 'end') return undefined
    const around = groupsAround(view.groups, id).find((group) => !isRegion(group))
    return markNames[mark] + (around ? ' of ' + names.get(around) : '')
  }
}

/**
 * Says what each send does. A choice, a split and a join are called by what led there when something leaves
 * them, and by what they mean when something reaches them.
 */
function eventsOf(view: View, journey: Travel[]): Map<Step, string[]> {
  const nameOf = spoken(view)
  const marks = new Map(view.nodes.flatMap(({ id, mark }) => (mark ? [[id, mark] as const] : [])))
  const links = new Map(view.edges.map((edge) => [edge.id, edge]))
  /** Who took each link last, and the links that last led to each place. */
  const senders = new Map<string, string>()
  const reached = new Map<string, string[]>()

  function sender(id: string, { arrived }: Place) {
    const mark = marks.get(id)
    const name = nameOf({ id, mark })
    if (name) return name
    const came = mark === 'join'
      ? view.edges.filter((edge) => arrived.get(id)?.has(edge.id)).map((edge) => edge.id)
      : reached.get(id) ?? []
    return joined([...new Set(came.map((key) => senders.get(key)!))]) || markNames[mark!]
  }
  function target(id: string) {
    const mark = marks.get(id)
    return nameOf({ id, mark }) ?? markMeanings[mark!]
  }

  const events = new Map<Step, string[]>()
  for (const { step, phase: { transfers }, before } of journey) {
    const said = events.get(step) ?? []
    events.set(step, said)
    const from = transfers.map((sent) => sender(sent.from, before))
    for (const { to } of transfers) reached.delete(to)
    for (const [i, { to, key }] of transfers.entries()) {
      senders.set(key, from[i])
      reached.set(to, [...reached.get(to) ?? [], key])
      const label = oneLine(links.get(key)?.label ?? '')
      said.push(from[i] + ' → ' + target(to) + (label && ' · ' + label))
    }
  }
  return events
}

/** What is current when a step starts and ends, what it travels between, and all of what it enters or leaves. */
function shownIn(view: View, journey: Travel[]) {
  const transfers = journey.flatMap(({ phase }) => phase.transfers)
  const places = journey.flatMap(({ before, between, after }) => [before, between, after])
  const ends = transfers.flatMap(({ from, to }) => [from, to])
  const shown = new Set(ends.flatMap((id) => partsWithin(view.groups, id)))
  for (const { now, arrived } of [places[0], places.at(-1)!])
    for (const { id } of view.nodes) if (now.has(id) || arrived.has(id)) shown.add(id)
  for (const { id } of view.groups) {
    const parts = partsWithin(view.groups, id)
    const current = places.filter(({ now }) => now.has(id)).length
    const enteredOrLeft = current > 0 && current < places.length
    // Without a start, the heading is what says "Now", so the whole composite state has to be there.
    const isAlone = current > 0 && !parts.some((part) => shown.has(part))
    if (enteredOrLeft || isAlone) for (const part of parts) shown.add(part)
  }
  for (const { id, attached } of view.nodes) if (attached && shown.has(attached)) shown.add(id)
  return {
    nodes: view.nodes.filter(({ id }) => !shown.size || shown.has(id)).map(({ id }) => id),
    routes: [...new Set(transfers.map(({ key }) => key))].sort(),
  }
}

/** The counterpart of `account` for a state diagram, where a step says which state something is in. */
export function stateAccount(view: View): Pick<Diagram, 'focus' | 'transcript'> {
  const steps = view.story?.steps ?? []
  const journey = [...travels(view)]
  const events = eventsOf(view, journey)
  return {
    focus: focusAreas(steps, (step) => shownIn(view, journey.filter((travel) => travel.step === step))),
    transcript: steps.map((step) => ({
      id: step.id,
      caption: step.caption,
      events: events.get(step) ?? [],
      outcome: nowWords(view, whereabouts(view, { step: step.id, t: step.settleAt })),
    })),
  }
}
