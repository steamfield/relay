/** Resolve ordered actions against the graph. Ownership changes belong to the timeline. */
import { identifier, fail } from './syntax.mjs'
import { argumentsFor } from './arguments.mjs'
import { readChanges } from './gantt/changes.js'
import { linkBetween } from '../links.js'

const arrows = { dotted: '-.->', solid: '-->' }

/** Shows how to give a link an ID that nothing in the graph has yet. */
function naming({ from, to, style, weight }, nodes, edges) {
  const taken = new Set([...nodes.keys(), ...edges.map((edge) => edge.id)])
  let number = 1
  while (taken.has('e' + number)) number++
  const arrow = weight === 'thick' ? '==>' : arrows[style]
  return 'Give the link an ID in the graph: ' + from + ' e' + number + '@' + arrow + ' ' + to + '.'
}

/** A note says something about the system and isn't a part of it, so it does nothing in a story. */
function refuseNote(part, range) {
  if (part.shape === 'note')
    fail('E_CONFLICT', range, 'A note isn’t a part of the system.', 'Remove this command, or give the part another shape.')
}

/**
 * Adds every part a command names to `mentions`, after the ones in the graph.
 * @param classes - The classes a legend can explain, by name.
 * @param {ReturnType<typeof import('./state-commands.js').stateCommands>} [states] - State diagram sends.
 * @param {typeof import('./still-commands.js').refuseStillCommand} [refuse] - Commands this type can't use.
 * @param {import('./mermaid/gantt.js').GanttGraph['idRepair']} [idRepair] - Repairs an unnamed Gantt task.
 * @param titled - Whether the diagram has a title of its own, so its first view needs none.
 * @throws A diagnostic at the first invalid command.
 */
export function parseCommands(
  rows, nodes, ends, edges, mentions, classes, sequence = false, states, refuse = states?.refuse, idRepair,
  titled = false,
) {
  const plan = !!idRepair
  const requested = []
  const steps = []
  const metadata = []
  const seen = new Map()
  const legend = new Map()
  const stepIds = new Map()
  const actions = []
  let step
  let phase
  let poster
  let version
  function finishPhase() {
    if (!phase) return
    if (step.phases.length > 1 && !phase.sends.size) {
      fail('E_SYNTAX', phase.range, 'A split phase has no send.', 'Add a send or remove the separator.')
    }
  }

  for (const { row, name, range, span } of rows) {
    refuse?.(row, name, span, plan)
    const command = argumentsFor(
      row, name, range, span, name === 'send' ? ends : nodes, version, mentions, sequence, idRepair,
    )
    const { syntax, count, value, token, quoted, ref, names, namedLink, enumValue, unique, newPhase, action } =
      command
    actions.push(action)
    if (name === 'relay') {
      count(1)
      unique(seen, name)
      if (!/^[0-9]+$/.test(value(0))) syntax('Use %%@relay 1.')
      if (value(0) !== '1') fail('E_UNSUPPORTED', token(0), 'Unsupported Relay version.', 'Use version 1.')
      version = 1
      seen.set(name, range)
    } else if (name === 'step') {
      count(2, 4)
      finishPhase()
      const stepId = identifier(value(0), token(0))
      unique(stepIds, stepId, token(0))
      let duration = null
      if (action.args.length !== 2) {
        if (action.args.length !== 4 || value(2) !== 'for' || !/^\d+ms$/.test(value(3)))
          syntax('Use for 4000ms after the caption.')
        duration = Number(value(3).slice(0, -2))
        if (duration < 1500 || duration > 15000) syntax('Use 1500ms through 15000ms.')
      }
      phase = newPhase()
      step = { id: stepId, caption: quoted(1, 140), duration, range, phases: [phase] }
      stepIds.set(stepId, token(0))
      steps.push(step)
      if (!sequence && steps.length > 40) fail('E_LIMIT', range, 'Too many steps.', 'Split the explanation.')
    } else if (name === 'take') {
      count(0)
    } else if (['send', 'then', 'owner', 'state'].includes(name)) {
      if (!sequence && !phase) syntax('Start a step before actions.')
      if (name === 'then') {
        count(0)
        if (!phase.sends.size) syntax('Put a send in each split phase.')
        finishPhase()
        phase = newPhase()
        step.phases.push(phase)
        if (step.phases.length > 4) fail('E_LIMIT', range, 'Too many phases.', 'Start another step.')
      } else if (name === 'send' && states) {
        const { key, action: sent } = states.send(command)
        unique(phase.sends, key)
        phase.sends.set(key, sent)
      } else if (name === 'send') {
        const via = value(3) === 'via'
        const message = via ? 5 : 3
        count(3, message + 2)
        const from = ref(0)
        const to = ref(2)
        if (value(1) !== '->') syntax('Use sender -> receiver.')
        const usual = linkBetween(edges, from, to)
        if (!usual)
          fail('E_REFERENCE', token(2), 'Send has no graph link.', 'Declare a link between the sender and receiver.')
        const between = edges.filter(
          (edge) => (edge.from === from && edge.to === to) || (edge.from === to && edge.to === from),
        )
        const link = via ? namedLink(4, between, naming(usual, ends, edges)) : usual
        if (action.args.length > message) quoted(message, 40)
        if (action.args.length === message + 2) enumValue(message + 1)
        unique(phase.sends, link.id)
        // The story reads a send by position, and gets its link from the key.
        phase.sends.set(link.id, { ...action, args: [from, '->', to, ...action.args.slice(message)] })
        if (phase.sends.size > 6) fail('E_LIMIT', range, 'Too many simultaneous sends.', 'Split the phase.')
      } else if (name === 'owner') {
        count(2)
        const resource = ref(0)
        unique(phase.owners, resource)
        const holder = value(1) === '-' ? '-' : ref(1)
        refuseNote(nodes.get(resource), token(0))
        if (holder !== '-') refuseNote(nodes.get(holder), token(1))
        // The story takes this name for no holder at all.
        if (holder === '-' && value(1) !== '-')
          fail('E_UNSUPPORTED', token(1), 'A part called - can’t hold another yet.', 'Give the part another ID.')
        if (holder !== '-' && holder !== resource && !linkBetween(edges, resource, holder)) {
          fail('E_REFERENCE', token(1), 'Holder has no graph link to the resource.', 'Connect the two nodes.')
        }
        phase.owners.set(resource, action)
      } else {
        count(2, 3)
        const target = ref(0)
        refuseNote(nodes.get(target), token(0))
        enumValue(1)
        if (action.args.length === 3) quoted(2, 40)
        // A sequence knows which writes coincide only after choosing branches and lining up parallel rounds.
        if (sequence) continue
        unique(phase.states, target)
        phase.states.set(target, action)
      }
    } else {
      if (step) syntax('Put metadata before the first step.')
      let key = name
      if (name === 'view') {
        if (metadata.length) syntax('Put view immediately after the marker.')
        count(1, 2)
        const path = names(0)
        action.segments = path
        if (path.length === 1 && (!titled || action.args.length === 2)) {
          count(2)
          quoted(1, 80)
        } else count(1)
      } else if (name === 'changes') {
        const request = readChanges(command)
        requested.push(request)
        key += ':' + request.task.id
      } else if (name === 'summary') {
        count(1)
        quoted(0, 300)
      } else if (name === 'legend') {
        count(2)
        const color = value(0)
        quoted(1, 60)
        if (!classes.has(color))
          fail('E_REFERENCE', token(0), 'Unknown legend color ' + color + '.', 'Name a class or a sequence color.')
        unique(legend, color, token(0))
        if (legend.size === 24)
          fail('E_LIMIT', token(0), 'A legend can have up to 24 entries.', 'Remove an entry.')
        legend.set(color, token(0))
        key += ':' + color
      } else if (name === 'poster') {
        count(1)
        const automatic = sequence && /^message-[1-9]\d*$/.test(value(0))
        poster = { id: automatic ? value(0) : identifier(value(0), token(0)), range: token(0) }
      } else {
        count(2, name === 'rows' ? 7 : 2)
        const target = ref(0, plan)
        key += ':' + target
        if (nodes.get(target).mark || nodes.get(target).attached)
          fail('E_UNSUPPORTED', token(0), 'This command needs a state.', 'Choose a state instead of a mark or note.')
        if (name === 'subtitle') quoted(1, states ? 80 : 40)
        else if (name === 'same') {
          const path = names(1)
          action.segments = path
          if (path.length === 1)
            fail(
              'E_SYNTAX',
              token(1),
              'Expected the path of a part.',
              'Use a view path, a dot and a part ID, such as shop.orders.',
            )
        } else {
          refuseNote(nodes.get(target), token(0))
          if (!['square', 'round', 'stacked'].includes(nodes.get(target).shape)) {
            fail(
              'E_UNSUPPORTED',
              token(0),
              'Metadata requires a rectangular or rounded node.',
              'Choose a node of a supported shape.',
            )
          }
          if (name === 'kind') enumValue(1)
          else {
            const neighbors = new Map()
            for (let index = 1; index < action.args.length; index++) {
              const neighbor = ref(index)
              refuseNote(nodes.get(neighbor), token(index))
              if (neighbor === target || !linkBetween(edges, target, neighbor))
                fail(
                  'E_REFERENCE',
                  token(index),
                  'Row target is not a direct neighbor.',
                  'Choose a connected node.',
                )
              unique(neighbors, neighbor, token(index))
              neighbors.set(neighbor, token(index))
            }
          }
        }
      }
      unique(seen, key)
      seen.set(key, range)
      metadata.push(action)
    }
  }
  finishPhase()
  if (!sequence && poster && !stepIds.has(poster.id))
    fail('E_REFERENCE', poster.range, 'Poster step is missing.', 'Choose a declared step.')
  return { version, metadata, steps, actions, requested }
}
