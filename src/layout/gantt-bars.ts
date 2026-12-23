/** Places a task's bar or diamond, and its check, on a strip. */
import type { PlanRow, Rect, Task } from '../contract.js'
import type { Axis } from './gantt-axis.js'

/** Puts the mark in the middle of its strip, over the task's dates. */
export function markOn(strip: Rect, axis: Axis, task: Task): Pick<PlanRow, 'bar' | 'check'> {
  throw new Error('not implemented')
}
