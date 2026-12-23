/** Plays the written sends of a state diagram, refuses the ones that can't happen, and adds what follows by itself. */
import { oneLine, type Edge, type Transfer } from '../contract.js'
import { groupsAround } from '../groups.js'
import { stateStoryLimits } from '../payload/limits.js'
import { reject, type Action, type Commands, type Heading } from './compile.js'
import { listed } from './state-names.js'
import { arrive, begin, canLeave, depart, follow, type Graph as Followed, type Place } from './states.js'

type Graph = Omit<Followed, 'edges'> & { edges: Pick<Edge, 'id' | 'from' | 'to' | 'label'>[] }

interface Send {
  key: string
  from: string
  to: string
  action: Action
}
type Step = Heading & { phases: Commands[] }
type Spelled = (id: string) => string

/** Text as a command takes it. */
export const quotedText = (text: string) => '"' + text.replace(/["\\]/g, '\\$&') + '"'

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

/** The command that takes an arrow. The text is there when several arrows join the same two ends. */
export function writtenSend({ edges }: Graph, { from, to, label }: Graph['edges'][number], spelled: Spelled) {
  const several = edges.filter((edge) => edge.from === from && edge.to === to).length > 1
  return `%%@send ${spelled(from)} -> ${spelled(to)}` + (several && label ? ' ' + quotedText(oneLine(label)) : '')
}

/** Finds the author's send that got something to a mark, going back through what Relay added after it. */
function causeOf(view: Graph, id: string, sends: Send[], added: Transfer[][]): Send {
  for (const round of added.toReversed()) id = round.find(({ to }) => to === id)?.from ?? id
  const direct = sends.find(({ to }) => to === id)
  if (direct) return direct
  // It was a start, so a send entered a composite state around it.
  for (const around of groupsAround(view.groups, id)) {
    const entered = sends.find(({ to }) => to === around || groupsAround(view.groups, to).includes(around))
    if (entered) return entered
  }
  return sends.at(-1)!
}

/** Finds the author's send that led to most of what moves in a round Relay added. The later one of several. */
function mainCause(view: Graph, sends: Send[], added: Transfer[][], round: number): Send {
  const causes = (added[round] ?? []).map(({ from }) => causeOf(view, from, sends, added.slice(0, round)))
  const shares = sends.map((send) => causes.filter((cause) => cause === send).length)
  return sends[shares.lastIndexOf(Math.max(...shares))]
}

/**
 * @param reached - The send that got something to each choice in this step.
 * @throws A positioned diagnostic when the step would end on a choice, which has no name to say.
 */
function checkEnd(view: Graph, place: Place, reached: Map<string, Send>, spelled: Spelled) {
  const [choice, cause] = [...reached].find(([id]) => place.now.has(id)) ?? []
  if (choice === undefined || !cause) return
  const way = view.edges.find((edge) => edge.from === choice)
  reject(
    'E_CONFLICT', cause.action.argumentRanges[2], 'A step can’t end on the choice ' + spelled(choice) + '.',
    way
      ? 'Add %%@then and ' + writtenSend(view, way, spelled) + ', or another way out.'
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
    const reached = new Map<string, Send>()
    for (const phase of step.phases) {
      phases.push(phase)
      const sends = sendsOf(phase)
      if (!sends.length) continue
      if (sends.length > mostSends)
        reject(
          'E_LIMIT', sends[mostSends].action.range, 'More than ' + mostSends + ' sends would travel at the same time.',
          'Put some of them after %%@then.',
        )
      const before = place ?? begin(view, sends[0].from)
      for (const send of sends) checkSender(view, before, send, spelled)
      checkTogether(view, before, sends, spelled)
      const next = follow(view, arrive(view, depart(view, before, sends), sends), mostPhases - phases.length)
      phases.push(...next.phases.map((round) => addedPhase(round, sends.at(-1)!.action)))
      if (phases.length > mostPhases)
        reject(
          'E_LIMIT', mainCause(view, sends, next.phases, next.phases.length - 1).action.range,
          'With the starts and splits after this send, the step has more than ' + mostPhases + ' phases.',
          'Start another step before this send, or use fewer splits in a row.',
        )
      const crowded = next.phases.findIndex((round) => round.length > mostSends)
      if (crowded >= 0)
        reject(
          'E_LIMIT', mainCause(view, sends, next.phases, crowded).action.range, 'More than ' + mostSends + ' sends would travel at the same time.',
          'Send fewer things at once, or split into fewer.',
        )
      place = next.place
      for (const { id, mark } of view.nodes) {
        const isNew = !before.now.has(id) || sends.some(({ from }) => from === id)
        if (mark === 'choice' && place.now.has(id) && isNew) reached.set(id, causeOf(view, id, sends, next.phases))
      }
    }
    if (place) checkEnd(view, place, reached, spelled)
    return { ...step, phases }
  })
}
