/** The checks only a state diagram needs. A page that plays flowcharts doesn't load them. */
import type { SceneType } from './scene.js'

export const stateScene: SceneType = {
  rule: () => {
    throw new Error('not implemented')
  },
}
