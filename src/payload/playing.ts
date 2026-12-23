/** What the player and the explorer read. Only a flowchart can play, so no other type is checked here. */
import type { Result } from '../contract.js'
import { flowchartScene, sceneDecoder, sceneRule } from './scene.js'
import { indexRule, type ViewIndex } from './views.js'
import { decode } from './wire.js'

export type { ViewIndex } from './views.js'

export const decodeScene = sceneDecoder(sceneRule({ flowchart: flowchartScene }))

/** Reject a broken root independently of all other figures on the page. */
export function decodeIndex(text: unknown): Result<ViewIndex> {
  return decode(indexRule, text)
}
