/** The checks only an ER or a class diagram needs. Their figures never play, so no page loads them. */
import { check } from './check.js'
import type { SceneType } from './scene.js'

/** Checks an ER diagram: its tables, their drawn rows and the words at the ends of its links. */
export const erScene: SceneType = {
  rule(_, at) {
    check(false, at, 'Relay can’t check an ER diagram yet.')
    throw new Error('Unreachable.')
  },
}

/** Checks a class diagram: its classes with both their sections, its notes and the words at the ends of its links. */
export const classScene: SceneType = {
  rule(_, at) {
    check(false, at, 'Relay can’t check a class diagram yet.')
    throw new Error('Unreachable.')
  },
}
