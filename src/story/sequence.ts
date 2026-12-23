/** Groups a sequence's chosen messages and state changes into steps for the shared clock. */
import { direction, oneLine, type Edge, type Sequence, type Span, type Story } from '../contract.js'
import { reject, type Action, type Commands, type Heading } from './compile.js'
import { pathThrough, takenLists, type Headings } from './rounds.js'

type Message = Pick<Edge, 'id' | 'from' | 'to' | 'ends' | 'label'> & { range: Span }
type Draft = Heading & { phases: Commands[] }
interface Conversation {
  nodes: { id: string; label: string }[]
  edges: Message[]
  sequence: Sequence
}

/** Describes a round using the participants’ visible names and the text of each message. */
export function automaticCaption(messages: Pick<Edge, 'from' | 'to' | 'ends' | 'label'>[], names: Map<string, string>) {
  const sentences = messages.map((message) => {
    const { from, to } = direction(message)
    const { label } = message
    return oneLine(names.get(from)! + ' to ' + names.get(to)! + (label ? ': ' + label : ''))
  })
  return sentences.length === 1 ? sentences[0] : sentences.join('. ') + '.'
}

/** Makes the captions of an automatic story again, for participants that took their names from another view. */
export function recaptioned(story: Story, { nodes, edges }: Pick<Conversation, 'nodes' | 'edges'>): Story {
  const names = new Map(nodes.map(({ id, label }) => [id, label]))
  const links = new Map(edges.map((edge) => [edge.id, edge]))
  const steps = story.steps.map((step) => {
    const messages = step.timed.flatMap(({ transfers }) => transfers.map(({ key }) => links.get(key)!))
    return { ...step, caption: automaticCaption(messages, names) }
  })
  return { ...story, steps }
}

function phase(messages: Message[]): Commands {
  const sends = new Map<string, Action>()
  for (const message of messages) {
    const { id, range } = message
    const { from, to } = direction(message)
    if (sends.size === 6)
      reject('E_LIMIT', range, 'Only six messages can travel together.', 'Split the parallel block.')
    sends.set(id, { name: 'send', args: [from, '->', to], range, argumentRanges: [] })
  }
  return { sends, states: new Map(), owners: new Map() }
}

function write(at: Commands, key: string, action: Action) {
  const part = action.args[0]
  const previous = at.states.get(part)
  if (previous)
    reject('E_CONFLICT', action.range, 'Two states for ' + part + ' at once.', 'Keep one state.', previous.range)
  at.states.set(part, action)
  at.labels ??= []
  at.labels.push(key)
}

function start(steps: Draft[], heading: Heading, phases: Commands[] = []) {
  if (steps.length === 60)
    reject('E_LIMIT', heading.range, 'A sequence can play up to 60 steps.', 'Split the explanation.')
  steps.push({ ...heading, phases })
}

function send(step: Draft | undefined, messages: Message[]) {
  const range = messages[0].range
  if (!step)
    reject('E_SYNTAX', range, 'This message has no step.', 'Put a step before the first message.')
  if (step.phases.filter((p) => p.sends.size).length === 8)
    reject('E_LIMIT', range, 'A step can have up to eight message phases.', 'Start another step.')
  step.phases.push(phase(messages))
}

/**
 * Builds only the steps that play, keeping skipped headings for the author's report.
 * @throws A positioned diagnostic for a conflicting state, a misplaced message or a story over a limit.
 */
export function sequenceSteps(
  { nodes, edges, sequence }: Conversation,
  written: Heading[],
  { headings, states }: { headings: Headings; states: Map<string, Action> },
) {
  const { events } = pathThrough(sequence.items, headings)
  const automatic = !events.some((event) => event.type === 'step')
  const names = new Map(nodes.map(({ id, label }) => [id, label]))
  const links = new Map(edges.map((edge) => [edge.id, edge]))
  const unused = new Map(written.map((heading) => [heading.id, heading]))
  const steps: Draft[] = []
  const initial: Commands[] = []
  for (const event of events) {
    if (event.type === 'step') {
      start(steps, unused.get(event.id)!)
      unused.delete(event.id)
    } else if (event.type === 'round') {
      const messages = event.keys.map((key) => links.get(key)!)
      if (automatic) {
        const id = 'message-' + (steps.length + 1)
        const caption = automaticCaption(messages, names)
        const heading = { id, caption, duration: 1800, range: messages[0].range }
        start(steps, heading, steps.length ? [] : initial)
      }
      send(steps.at(-1), messages)
    } else {
      const action = states.get(event.key)!
      const step = steps.at(-1)
      if (!step && !automatic)
        reject('E_SYNTAX', action.range, 'This state has no step.', 'Put it after the first step heading.')
      const phases = step?.phases ?? initial
      if (!phases.length) phases.push(phase([]))
      write(phases.at(-1)!, event.key, action)
    }
  }
  if (!steps.length && events[0]?.type === 'state')
    reject('E_SYNTAX', states.get(events[0].key)!.range, 'No step for this state.', 'Add a step.')
  for (const step of steps) if (!step.phases.length) step.phases.push(phase([]))
  const onPath = new Set(takenLists(sequence.items).flatMap((items) => [...(headings.get(items)?.values() ?? [])].flat()))
  const skipped = [...unused.keys()].map((id) => {
    const reason = onPath.has(id) ? 'the story ends at a break before it' : 'its branch isn’t taken'
    return 'Step ' + id + ' isn’t played, because ' + reason + '.'
  })
  return { steps, automatic, skipped }
}
