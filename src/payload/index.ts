/** Versioned data boundary shared by the server serializer and browser bootstrap. */
import type { Diagram, Result } from '../contract.js'
import { guarded } from './check.js'
import { flowchartScene, sceneDecoder, sceneRule } from './scene.js'
import { ganttScene } from './gantt-scene.js'
import { pictureScene } from './picture-scene.js'
import { sequenceScene } from './sequence-scene.js'
import { stateScene } from './state-scene.js'
import { classScene, erScene } from './tables-scene.js'
import { compactInside, indexRule, withoutDerivedIds } from './views.js'
import { encode } from './wire.js'

export { decodeIndex, type ViewIndex } from './playing.js'

const scene = sceneRule({
  flowchart: flowchartScene,
  sequence: sequenceScene,
  state: stateScene,
  er: erScene,
  class: classScene,
  gantt: ganttScene,
  picture: pictureScene,
})

/** Return a checked, detached and immutable scene for direct in-memory rendering. */
export function validateScene(input: unknown): Result<Diagram> {
  return guarded(() => scene(input, '$'))
}

/** Encode for an inert application/json script body. Use separate escaping for HTML attributes. */
export function encodeScene(input: unknown): Result<string> {
  return encode(scene, input, (view) => ({
    ...view,
    edges: withoutDerivedIds(view.edges),
    nodes: compactInside(view.nodes),
    groups: compactInside(view.groups),
  }))
}

/** Reads one published diagram of any type. */
export const decodeScene = sceneDecoder(scene)

/** Encode one root with its scoped figure identifiers in source order. */
export function encodeIndex(input: unknown): Result<string> {
  return encode(indexRule, input, (index) => ({
    ...index,
    views: index.views.map((view) => ({
      ...view,
      edges: withoutDerivedIds(view.edges),
      nodes: compactInside(view.nodes),
      groups: compactInside(view.groups),
    })),
  }))
}
