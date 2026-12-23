/** Plays the written sends of a state diagram, refuses the ones that can't happen, and adds what follows by itself. */
import type { Transfer } from '../contract.js'
import { partsWithin } from '../groups.js'
import { stateStoryLimits } from '../payload/limits.js'
import { reject, type Action, type Commands, type Heading } from './compile.js'
import { listed } from './state-names.js'
import { arrive, begin, canLeave, depart, follow, type Graph, type Place } from './states.js'

interface Send {
  key: string
  from: string
  to: string
  action: Action
}
type Step = Heading & { phases: Commands[] }
type Spelled = (id: string) => string

const { phases: mostPhases, sends: mostSends } = stateStoryLimits.story

const sendsOf = ({ sends }: Commands): Send[] =>
  [...sends].map(([key, action]) => ({ key, from: action.args[0], to: action.args[2], action }))

const markOf = ({ nodes }: Graph, id: string) => nodes.find((node) => node.id === id)?.mark

/** Says where the next send can leave from instead. */
function whereNow(view: Graph, place: Place, spelled: Spelled) {
  const ids = [...view.nodes.filter(({ mark }) => mark !== 'end'), ...view.groups].map(({ id }) => id)
  const here = ids.filter((id) => canLeave(view, place, id)).map(spelled)
  if (here.length) return 'Send from where something is now: ' + listed(here) + '.'
  if (place.arrived.size) return 'Everything waits at a join. Start the story before the split that leads there.'
  return 'Everything has ended here. Remove this send.'
}

/** @throws A positioned diagnostic when nothing is where a send leaves from. */
function checkSender(view: Graph, place: Place, { from, action }: Send, spelled: Spelled) {
  const at = action.argumentRanges[0]
  const mark = markOf(view, from)
  if (mark === 'fork')
    reject(
      'E_CONFLICT', at, 'A split goes on to everything after it by itself.',
      'Remove this send. A send to ' + spelled(from) + ' starts everything after it.',
    )
  if (canLeave(view, place, from)) return
  if (mark === 'join') {
    const arrived = place.arrived.get(from)
    const missing = view.edges.filter((edge) => edge.to === from && !arrived?.has(edge.id))
    const names = [...new Set(missing.map((edge) => spelled(edge.from)))]
    reject(
      'E_CONFLICT', at, spelled(from) + ' still waits for ' + listed(names) + '.',
      'Send ' + listed(names) + ' to ' + spelled(from) + ' first.',
    )
  }
  reject(
    'E_CONFLICT', at, 'Nothing is at ' + spelled(from) + ' at this point of the story.',
    whereNow(view, place, spelled),
  )
}

/**
 * Checks that one send doesn't end what another in the same phase leaves from. What goes to a join is exempt,
 * because the join gives it back when its composite state ends.
 *
 * @throws A positioned diagnostic at the later of the two.
 */
function checkTogether(view: Graph, place: Place, sends: Send[], spelled: Spelled) {
  const ends = (send: Send, other: Send) =>
    markOf(view, other.to) !== 'join' && !canLeave(view, depart(view, place, [send]), other.from)
  for (const [i, send] of sends.entries()) {
    const at = send.action.argumentRanges[0]
    for (const earlier of sends.slice(0, i)) {
      const related = earlier.action.range
      if (send.from === earlier.from)
        reject(
          'E_CONFLICT', at, spelled(send.from) + ' can’t take two arrows at the same time.',
          'Keep one of the two sends.', related,
        )
      if (ends(earlier, send) || ends(send, earlier))
        reject(
          'E_CONFLICT', at, 'One of these sends ends the composite state that the other one is in.',
          'Keep the send that leaves the composite state, or put the other one before it with %%@then.', related,
        )
    }
  }
}

/** Turns the sends that Relay adds into a phase like the author's. */
function addedPhase(sends: Transfer[], { range }: Action): Commands {
  const actions = sends.map(({ key, from, to }): [string, Action] =>
    [key, { name: 'send', args: [from, '->', to], range, argumentRanges: [] }])
  return { sends: new Map(actions), states: new Map(), owners: new Map() }
}

/** @throws A positioned diagnostic when a step would end on a choice, which has no name to say. */
function checkEnd(view: Graph, { now }: Place, sends: Send[], spelled: Spelled) {
  const choice = view.nodes.find(({ id, mark }) => mark === 'choice' && now.has(id))?.id
  if (choice === undefined) return
  const cause = sends.findLast(({ to }) => partsWithin(view.groups, to).includes(choice)) ?? sends.at(-1)!
  const ways = view.edges.filter((edge) => edge.from === choice).map((edge) => spelled(edge.to))
  reject(
    'E_CONFLICT', cause.action.argumentRanges[2], 'A step can’t end on the choice ' + spelled(choice) + '.',
    ways.length
      ? 'Add %%@then and %%@send ' + spelled(choice) + ' -> ' + ways[0] + ', or another way out.'
      : 'Give the choice an arrow out in the diagram.',
  )
}

/**
 * Returns the steps with a phase for each round that starts and splits add.
 *
 * @param spelled - Writes an ID the way a command names it.
 * @throws A positioned diagnostic at the first send that can't happen, or that makes a step too long.
 */
export function stateSteps(view: Graph, steps: Step[], spelled: Spelled): Step[] {
  let place: Place | undefined
  return steps.map((step) => {
    const phases: Commands[] = []
    const written = step.phases.flatMap(sendsOf)
    for (const phase of step.phases) {
      phases.push(phase)
      const sends = sendsOf(phase)
      if (!sends.length) continue
      const before = place ?? begin(view, sends[0].from)
      for (const send of sends) checkSender(view, before, send, spelled)
      checkTogether(view, before, sends, spelled)
      const next = follow(view, arrive(view, depart(view, before, sends), sends), mostPhases - phases.length)
      const { action } = sends.at(-1)!
      phases.push(...next.phases.map((round) => addedPhase(round, action)))
      if (phases.length > mostPhases)
        reject(
          'E_LIMIT', action.range,
          'With the starts and splits after this send, the step has more than ' + mostPhases + ' phases.',
          'Start another step before this send, or use fewer splits in a row.',
        )
      if (phases.some((round) => round.sends.size > mostSends))
        reject(
          'E_LIMIT', action.range, 'More than ' + mostSends + ' sends would travel at the same time.',
          'Send fewer things at once, or split into fewer.',
        )
      place = next.place
    }
    if (place && written.length) checkEnd(view, place, written, spelled)
    return { ...step, phases }
  })
}
