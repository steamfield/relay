/** Reads what a plan's figure carries for the page's script. */
import type { PlanData } from '../contract.js'
import { readPlan } from '../payload/plan-data.js'

/** Gives nothing for a figure that isn't a plan, and for data this version can't read. */
export function dataOf(figure: HTMLElement): PlanData | undefined {
  const read = readPlan(figure.querySelector(':scope > [data-relay-plan]')?.textContent ?? '')
  return read.ok ? read.value : undefined
}
