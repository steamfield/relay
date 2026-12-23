/** The checks only a Gantt chart needs. Its figures never play, so no page loads them. */
import type { SceneType } from './scene.js'

/** Checks a Gantt chart: its tasks and dates, and that both drawings put each bar where its dates are. */
export const ganttScene: SceneType = {
  rule: () => {
    throw new Error('not implemented')
  },
}
