/** The text version of a Gantt chart: each section with its tasks, their dates and what they wait for. */
import type { View } from '../contract.js'

/** One sentence for the plan, one for each task and one for its markers, in that order and as plain text. */
export interface PlanText {
  /** "This plan runs from 4 to 25 January 2027." */
  opening: string
  /** `name` is left out for the tasks before the first section. */
  sections: { name?: string; tasks: string[] }[]
  /** "Marked on the plan: Summer sale, 1 July." */
  markers?: string
}

export function planText(view: View): PlanText {
  throw new Error('not implemented')
}
