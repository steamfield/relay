/** The checks only a state diagram needs. A page that plays flowcharts doesn't load them. */
import type { Mark, Part } from '../contract.js'
import { markNames } from '../state-words.js'
import { check, id, lines, list, oneOf, optional, record, text, type Rule } from './check.js'
import { geometryFields } from './geometry.js'
import { stateLimits } from './limits.js'
import { nodeFields, sceneFields, type SceneType } from './scene.js'

const shapes: Record<Mark, Part['shape']> = {
  start: 'circle',
  end: 'circle',
  choice: 'diamond',
  fork: 'square',
  join: 'square',
}

const node = record({
  ...nodeFields,
  mark: optional(oneOf('start', 'end', 'choice', 'fork', 'join')),
  subtitle: lines(80, true),
  status: oneOf(false),
  rows: list(id, 0),
  owners: list(id, 0),
  details: list(id, 0),
})

const statePart: Rule<Part> = (input, at) => {
  const part = node(input, at)
  check(part.shape === (part.mark ? shapes[part.mark] : 'round'), at + '.shape')
  if (part.mark) {
    check(part.label === markNames[part.mark], at + '.label')
    check(!part.subtitle && !part.href && !part.inside && !part.outside, at)
  }
  return part
}

/** Checks a still state diagram and the marks at the ends of its links. */
export const stateScene: SceneType = {
  rule: record({
    ...sceneFields(stateLimits, record(geometryFields(stateLimits)), 'state', statePart),
    type: oneOf('state'),
    accessible: optional(record({ title: optional(text(80)), description: optional(text(300)) })),
  }),
}
