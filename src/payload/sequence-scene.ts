/** The checks only a sequence needs. A page that plays flowcharts doesn't load them. */
import { oneOf, record } from './check.js'
import { geometryFields } from './geometry.js'
import { sequenceLimits } from '../limits.js'
import { accessible, nodeFields, sceneFields, type SceneType } from './scene.js'
import { checkSequence, sequenceRule } from './sequence.js'
import { sequenceGeometry } from './sequence-geometry.js'

export const sequenceScene: SceneType = {
  rule: record({
    ...sceneFields(sequenceLimits, record({ ...geometryFields(sequenceLimits), sequence: sequenceGeometry }), 'sequence', record(nodeFields)),
    type: oneOf('sequence'),
    sequence: sequenceRule,
    accessible,
  }),
  check: (view) => checkSequence(view, view.layouts),
}
