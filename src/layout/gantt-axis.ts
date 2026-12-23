/** Decides where a plan starts and ends, and which dates go along the top. */
import type { Day, Plan, PlanGeometry } from '../contract.js'

/** The time both drawings cover. */
export interface Axis {
  first: Day
  /** The day after the last one drawn. */
  last: Day
}

/** Finds the whole weeks or months around the tasks, from what fits along the top of a phone. */
export function axisOf(plan: Plan): Axis {
  throw new Error('not implemented')
}

/** Picks the dates that have room between the edges of the strips. */
export function datesAlong(plan: Plan, axis: Axis, left: number, right: number): PlanGeometry['dates'] {
  throw new Error('not implemented')
}
