/** Checks a prepared picture: what it says, both drawings and the one part it's in. */
import type { SceneType } from './scene.js'

/** @throws If the picture or a drawing has anything Relay doesn't write. */
export const pictureScene: SceneType = {
  rule() {
    throw new Error('not implemented')
  },
}
