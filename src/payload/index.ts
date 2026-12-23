/** Versioned data boundary shared by the server serializer and browser bootstrap. */
import type { Diagram, Result } from '../contract.js'
import { check, guarded } from './check.js'
import { sceneRule } from './scene.js'
import { compactInside, indexRule, withoutDerivedIds, type ViewIndex } from './views.js'
import { decode, encode } from './wire.js'

export type { ViewIndex } from './views.js'

/** Return a checked, detached and immutable scene for direct in-memory rendering. */
export function validateScene(input: unknown): Result<Diagram> {
  return guarded(() => sceneRule(input, '$'))
}

/** Encode for an inert application/json script body. Use separate escaping for HTML attributes. */
export function encodeScene(input: unknown): Result<string> {
  return encode(sceneRule, input, (view) => ({
    ...view,
    edges: withoutDerivedIds(view.edges),
    nodes: compactInside(view.nodes),
    groups: compactInside(view.groups),
  }))
}

/** Bind the scene to the metric profile of the host's existing static figure. */
export function decodeScene(text: unknown, expectedMetrics: unknown = 'system-1'): Result<Diagram> {
  return decode((input, at) => {
    const scene = sceneRule(input, at)
    check(scene.metrics === expectedMetrics, '$.metrics', 'Figure and scene metrics differ.')
    return scene
  }, text)
}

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

/** Reject a broken root independently of all other figures on the page. */
export function decodeIndex(text: unknown): Result<ViewIndex> {
  return decode(indexRule, text)
}
