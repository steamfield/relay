/** The checks only a sequence needs. A page that plays flowcharts doesn't load them. */
import { oneOf, optional, record, text } from './check.js'
import { geometryFields } from './geometry.js'
import { sequenceLimits } from './limits.js'
import { sceneFields, type SceneType } from './scene.js'
import { checkSequence, sequenceRule } from './sequence.js'
import { sequenceGeometry } from './sequence-geometry.js'

export const sequenceScene: SceneType = {
  rule: record({
    ...sceneFields(sequenceLimits, record({ ...geometryFields(sequenceLimits), sequence: sequenceGeometry }), 'sequence'),
    type: oneOf('sequence'),
    sequence: sequenceRule,
    accessible: optional(record({ title: optional(text(80)), description: optional(text(300)) })),
  }),
  check: (view) => checkSequence(view, view.layouts),
}
