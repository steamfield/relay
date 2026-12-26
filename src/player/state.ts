/** Plays a state diagram. A page loads this file only when it has a state diagram with a story. */
import { insideText, type Diagram, type Facts } from '../contract.js'
import { partsWithin } from '../groups.js'
import { stateScene } from '../payload/state-scene.js'
import { escape } from '../render/text.js'
import { states } from '../render/state.js'
import { nowLine } from '../render/state-now.js'
import { arrivedAt } from '../state-words.js'
import { nowWords } from '../story/state-names.js'
import { stops, whereabouts } from '../story/states.js'
import type { Frame } from '../story/sample.js'
import type { Playable } from './playable.js'

/**
 * Finds what a phone keeps in sight for a whole step besides what the step moves. It is the same at every
 * instant, so the drawing doesn't jump while something is on its way.
 */
function current(scene: Diagram, id: string) {
  const step = scene.story!.steps.find((step) => step.id === id)!
  const instants = [step.start, ...step.timed.map((phase) => phase.arrive)]
  const places = instants.map((t) => whereabouts(scene, { step: id, t }))
  const parts = places.flatMap(({ now, joins }) => [...now, ...joins.map((join) => join.id)])
  const shown = new Set([...parts, ...scene.focus.find((focus) => focus.steps.includes(id))!.nodes])
  const { boxes, groups } = scene.layouts.compact
  // With everything in a composite state in sight, its outline is whole too.
  const extents = groups.flatMap(({ id, y, h }) =>
    parts.includes(id) && partsWithin(scene.groups, id).every((part) => shown.has(part)) ? [y, y + h] : [])
  for (const box of boxes)
    if (places.some(({ joins }) => joins.some((join) => join.id === box.id))) extents.push(arrivedAt(box).y + 4)
  return { parts, extents }
}

const rooms = new WeakMap<Diagram, string>()
/** Holds every line the story will say about where something is, unseen. */
function room(scene: Diagram): string {
  const known = rooms.get(scene)
  if (known !== undefined) return known
  const lines = new Set([...stops(scene)].map((stop) => nowWords(scene, stop)))
  const reserved = [...lines].map((words) => `<div data-reserve="${escape(words)}"></div>`).join('')
  rooms.set(scene, reserved)
  return reserved
}

/** Says where something is, with room for the longest line of the story so nothing under it moves. */
const summary = (scene: Diagram, _facts: Facts, frame: Frame) =>
  `<div class="relay-now">${nowLine(scene, frame)}${room(scene)}</div>`

/** How the player draws and checks a state diagram. */
export const state: Playable = {
  draw: states,
  scene: stateScene,
  summary,
  message(scene, transfer) {
    const i = scene.story!.steps.findIndex((step) => step.timed.some((phase) => phase.transfers.includes(transfer)))
    const moves = scene.story!.steps[i].timed.flatMap((phase) => phase.transfers)
    return { event: scene.transcript[i].events[moves.indexOf(transfer)], label: '' }
  },
  focus(scene, frame, svg, full, crop) {
    if (full) return 'Focus on step'
    crop(scene, frame.step!, svg, current(scene, frame.step!))
    return 'Show all ' + insideText({ type: 'state', count: scene.nodes.filter((n) => !n.mark && !n.attached).length })
  },
}
