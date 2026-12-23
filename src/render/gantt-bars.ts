/** Draws what stands on a plan's strips: bars, diamonds, days off and the lines of markers. */
import type { PlanRow, Task } from '../contract.js'
import type { Plates } from './plates.js'

/** Draws one task's bar or diamond, and its check when it's done. */
export function taskMark(task: Pick<Task, 'status' | 'critical' | 'milestone'>, row: Pick<PlanRow, 'bar' | 'check'>, p: Plates['ordinary']): string {
  throw new Error('not implemented')
}
