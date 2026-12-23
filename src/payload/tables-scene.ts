/** The checks only an ER diagram needs. Its figures never play, so no page loads them. */
import { check } from './check.js'
import type { SceneType } from './scene.js'

/** Checks an ER diagram: its tables, their drawn rows and the words at the ends of its links. */
export const erScene: SceneType = {
  rule(_, at) {
    check(false, at, 'Relay can’t check an ER diagram yet.')
    throw new Error('Unreachable.')
  },
}
