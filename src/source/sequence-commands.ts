/** Places Relay commands between Mermaid statements, including inside choices and colored grounds. */
import type { Branch, SequenceItem, Span, State } from '../contract.js'
import { quoted } from '../story/compile.js'
import type { Headings } from '../story/rounds.js'
import { sequenceSteps } from '../story/sequence.js'
import { refuseUnknown } from './arguments.mjs'
import { parseCommands } from './commands.mjs'
import { nextKey } from './mermaid/sequence-blocks.js'
import type { Range } from './mermaid/parse.js'
import type { SequenceGraph } from './mermaid/sequence.js'
import type { Action } from './parse.js'
import { fail } from './syntax.mjs'

interface Row {
  name: string
  row: string
  range: Span
  span: (at: number, size: number) => Span
}
type Block = Extract<SequenceItem, { type: 'block' }>
type Choices = Map<Block, { branch: Branch; range: Span }>
interface Place {
  items: SequenceItem[]
  block?: Block
  branch?: Branch
  parallel?: boolean
}
const storyCommands = ['step', 'state', 'take']

function settingsFirst(rows: Row[], { edges, headerRange }: SequenceGraph) {
  const first = rows[0]
  if (first && first.name !== 'relay')
    fail('E_SYNTAX', first.range, 'The marker must come first.', 'Put %%@relay 1 before Relay commands.')
  const firstMessage = edges[0]?.range.start ?? Infinity
  const late: Span[] = []
  let started = false
  for (const { name, range, span } of rows) {
    refuseUnknown(name, span, true)
    const at = span(3, name.length)
    if (['send', 'then'].includes(name))
      fail('E_UNSUPPORTED', at, 'The messages already give the order.', 'Use one message per line.')
    if (['owner', 'rows'].includes(name))
      fail('E_UNSUPPORTED', at, 'A sequence can’t use %%@' + name + '.', 'Remove the command.')
    if (range.start < headerRange.start)
      fail('E_SYNTAX', range, 'Misplaced sequence command.', 'Put this after sequenceDiagram.')
    if (storyCommands.includes(name)) started = true
    else if (started || range.start > firstMessage) late.push(range)
  }
  if (!late.length) return
  const repair = late[0] === first.range
    ? 'Put %%@relay 1 before the first message. Put any settings right after %%@relay 1.'
    : 'Put the settings right after %%@relay 1, before the first message.'
  if (late.length === 1) fail('E_SYNTAX', late[0], 'Settings must precede the story.', repair)
  const message = 'Settings come too late'
  const diagnostic = { code: 'E_SYNTAX', range: late[0], message, repair, places: late }
  throw Object.assign(new Error(message), { diagnostic })
}

/** A section's range can end at its last message. Comments up to the next heading still belong to it. */
function placeAt(positions: Map<string, Range>, offset: number, place: Place): Place & { index: number } {
  for (const [index, item] of place.items.entries()) {
    const { start, end } = positions.get(item.key)!
    if (offset < start) return { ...place, index }
    if (offset >= end) continue
    if (item.type === 'ground') return placeAt(positions, offset, { ...place, items: item.items })
    if (item.type === 'block') {
      const branch = item.branches.findLast((b) => positions.get(b.key)!.start < offset)!
      return placeAt(positions, offset, {
        items: branch.items, block: item, branch, parallel: place.parallel || item.kind === 'par',
      })
    }
  }
  return { ...place, index: place.items.length }
}

function take(choices: Choices, { block, branch }: Place, range: Span) {
  if (!block || !branch || block.kind === 'loop' || block.kind === 'par')
    fail('E_SYNTAX', range, 'No branch to choose here.', 'Put %%@take inside alt, opt, critical or break.')
  const previous = choices.get(block)
  if (previous)
    fail('E_CONFLICT', range, 'This block already has a %%@take.', 'Choose just one branch.', previous.range)
  choices.set(block, { branch, range })
}

function markBranches(graph: SequenceGraph, choices: Choices, marked: Branch[], items = graph.sequence.items) {
  for (const item of items) {
    if (item.type === 'ground') markBranches(graph, choices, marked, item.items)
    if (item.type !== 'block') continue
    const { kind, branches } = item
    if (kind === 'par' && branches.length > 6) {
      const { start } = graph.positions.get(item.key)!
      const opening = graph.locate({ start, end: start + 3 })
      fail('E_LIMIT', opening, 'A par can have up to six branches.', 'Split the block.')
    }
    const picked = choices.get(item)?.branch
    for (const branch of branches) {
      marked.push(branch)
      const first = branch === branches[0]
      const body = first && kind !== 'break' && (kind === 'critical' || !picked)
      branch.taken = kind === 'par' || picked === branch || body
      markBranches(graph, choices, marked, branch.items)
    }
  }
}

function placeCommands(graph: SequenceGraph, actions: Action[]) {
  const { positions, sequence } = graph
  const headings: Headings = new Map()
  const choices: Choices = new Map()
  const states = new Map<string, Action>()
  const numbering = { graph, locate: graph.locate, keys: positions.size - graph.edges.length }
  for (const action of actions) {
    const { name, args, range } = action
    if (!storyCommands.includes(name)) continue
    const place = placeAt(positions, range.start, sequence)
    const { items, index } = place
    if (name === 'take') take(choices, place, range)
    else if (name === 'step') {
      if (place.parallel)
        fail('E_SYNTAX', range, 'Parallel branches play together.', 'Put the step before the par block.')
      const before = headings.get(items) ?? new Map<number, string[]>()
      before.set(index, [...(before.get(index) ?? []), args[0]])
      headings.set(items, before)
    } else {
      const key = nextKey(numbering, range)
      states.set(key, action)
      const [part, state, reason] = args
      items.splice(index, 0, { type: 'state', key, part, state: state as State, detail: quoted(reason) })
    }
  }
  return { headings, states, choices }
}

/**
 * Resolves the sequence's commands and builds the steps on the chosen path.
 * @throws A positioned diagnostic for an invalid command or story.
 */
export function sequenceCommands(rows: Row[], graph: SequenceGraph) {
  settingsFirst(rows, graph)
  const { nodes, edges, mentions, styles } = graph
  const participants = new Map(nodes.map((part) => [part.id, part]))
  const commands = parseCommands(rows, participants, participants, edges, mentions, styles.classes, true)
  if (!commands.version) return commands
  const placed = placeCommands(graph, commands.actions)
  const marked: Branch[] = []
  markBranches(graph, placed.choices, marked)
  const story = sequenceSteps(graph, commands.steps, placed)
  if (!story.steps.length) for (const branch of marked) delete branch.taken
  const poster = commands.metadata.find((action) => action.name === 'poster')
  if (poster && !story.steps.some((step) => step.id === poster.args[0]))
    fail('E_REFERENCE', poster.argumentRanges[0], 'Poster step is missing.', 'Choose a step that plays.')
  return { ...commands, ...story }
}
