/** Reads the commands of a state diagram, where a send takes one of the arrows and a mark has a name of its own. */
import { oneLine, type Span } from '../contract.js'
import { readPath, segment, spelledPath } from '../paths.js'
import { quotedText, stateSteps, writtenSend } from '../story/state-steps.js'
import { rejectChoice, type argumentsFor } from './arguments.mjs'
import type { StateGraph } from './mermaid/state.js'
import { fail } from './syntax.mjs'

type Command = ReturnType<typeof argumentsFor>
type Steps = Parameters<typeof stateSteps>[1]
/** The ID of everything a send can name, by its stored path: `Paid`, `start`, `Active.1.start`. */
type Ends = Map<string, string>

const refused = ['take', 'kind', 'rows', 'owner']

function endsOf({ nodes, groups }: StateGraph): Ends {
  const isDot = ({ mark }: StateGraph['nodes'][number]) => mark === 'start' || mark === 'end'
  const written = [
    ...nodes.filter((node) => !isDot(node) && !node.attached), ...groups.filter((group) => !group.region),
  ]
  const ends: Ends = new Map(written.map(({ id }) => [segment(id), id]))
  for (const { id, mark, group } of nodes.filter(isDot)) {
    const around = groups.find((candidate) => candidate.id === group)
    const place = around?.region ? [around.parent!, String(around.region.index)] : around ? [around.id] : []
    const path = [...place, mark!].map(segment).join('.')
    // The author's own state called start keeps its name.
    if (!ends.has(path)) ends.set(path, id)
  }
  return ends
}

/**
 * Finds the arrow a send takes. The text picks one of several between the same two states.
 * @throws A positioned diagnostic that lists the arrows there are.
 */
function linkFor(
  edges: StateGraph['edges'], from: string, to: string, command: Command, spelled: (id: string) => string,
) {
  const { value, string, token } = command
  const [start, end] = [spelled(from), spelled(to)]
  const links = edges.filter((edge) => edge.from === from && edge.to === to)
  if (!links.length) {
    const ways = [...new Set(edges.filter((edge) => edge.from === from).map((edge) => spelled(edge.to)))]
    const message = 'No arrow leads from ' + start + ' to ' + end + '.'
    if (!ways.length)
      fail('E_REFERENCE', token(2), message, 'Nothing leads out of ' + start + '. Add an arrow to the diagram.')
    rejectChoice('E_REFERENCE', token(2), message, 'From ' + start + ', send to: ' + ways.join(', ') + '.', ways)
  }
  const isWritten = value(3) !== undefined
  if (links.length === 1 && !isWritten) return links[0]
  const text = isWritten ? string(3).trim() : ''
  const found = links.find(({ label }) => oneLine(label) === text)
  if (found) return found
  const texts = links.flatMap(({ label }) => (label ? [quotedText(oneLine(label))] : []))
  if (!texts.length) fail('E_REFERENCE', token(3), 'This arrow has no text.', 'Remove the text from the send.')
  const repair = 'End the send with the text of its arrow: ' + texts.join(' or ') + '.'
  if (isWritten) rejectChoice('E_REFERENCE', token(3), 'No arrow here says this.', repair, texts)
  fail('E_REFERENCE', token(2), 'Several arrows lead from ' + start + ' to ' + end + '.', repair)
}

/**
 * Finds the arrow an author sends along so that something takes this one. A split, and a start with one way out
 * of a composite state, go on by themselves, so the send is the one that gets there.
 */
function sentAlong(
  graph: StateGraph, edge: StateGraph['edges'][number], seen = new Set<string>(),
): StateGraph['edges'][number] | undefined {
  const { from } = edge
  const { mark, group } = graph.nodes.find(({ id }) => id === from) ?? {}
  const isOnlyWay = graph.edges.filter((other) => other.from === from).length === 1
  if (mark !== 'fork' && !(mark === 'start' && group && isOnlyWay)) return edge
  if (seen.has(from)) return
  seen.add(from)
  const region = graph.groups.find(({ id, region }) => id === group && region)
  const entered = mark === 'fork' ? from : (region?.parent ?? group)
  for (const before of graph.edges.filter(({ to }) => to === entered)) {
    const found = sentAlong(graph, before, seen)
    if (found) return found
  }
}

/** Shows the send that would reach the state named in a `%%@state` command. */
function sendTo(row: string, graph: StateGraph, ends: Ends, spelled: (id: string) => string) {
  const written = /^%%@state[ \t]+((?:"(?:[^"\\]|\\.)*"|[^" \t])+)/.exec(row)?.[1] ?? ''
  const target = ends.get(readPath(written)?.map(({ id }) => segment(id)).join('.') ?? '')
  const leading = graph.edges.filter(({ from, to }) => to === target && from !== to)
  const edge = leading.map((each) => sentAlong(graph, each)).find((each) => each)
  if (!edge) return 'Move it with a send along an arrow, such as %%@send idle -> paid.'
  return 'Move it with ' + writtenSend(graph, edge, spelled) + '.'
}

/** Binds the rules for commands to one state diagram. */
export function stateCommands(graph: StateGraph) {
  const ends = endsOf(graph)
  const paths = new Map([...ends].map(([path, id]) => [id, spelledPath(path)]))
  // Only a top-level mark whose name went to a state has no path.
  const spelled = (id: string) => paths.get(id) ?? id
  return {
    /** @throws A positioned diagnostic for a command that a state diagram doesn't have. */
    refuse(row: string, name: string, span: (at: number, size: number) => Span) {
      const at = span(3, name.length)
      if (name === 'state')
        fail(
          'E_UNSUPPORTED', at, 'A state diagram shows where something is by its sends.',
          sendTo(row, graph, ends, spelled),
        )
      if (refused.includes(name))
        fail('E_UNSUPPORTED', at, 'A state diagram can’t use %%@' + name + '.', 'Remove this command.')
    },
    /** @throws A positioned diagnostic for an unknown state, or a send that no arrow allows. */
    send(command: Command) {
      const { count, value, syntax, stateEnd, action } = command
      count(3, 4)
      const from = stateEnd(0, ends)
      const to = stateEnd(2, ends)
      if (value(1) !== '->') syntax('Use sender -> receiver.')
      const { id } = linkFor(graph.edges, from, to, command, spelled)
      return { key: id, action: { ...action, args: [from, '->', to] } }
    },
    /** Checks the steps by playing them, and adds the sends that nobody writes. */
    play: (steps: Steps) => stateSteps(graph, steps, spelled),
  }
}
