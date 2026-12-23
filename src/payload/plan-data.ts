/**
 * Reads what a page's script needs about a plan. It imports no value, because the page loads it on its own and
 * the bundler would split the first download around anything the two share.
 */
import type { PlanData } from '../contract.js'

/** Checks the text of a plan's data as strictly as a scene's. Nothing is said about what's wrong with it. */
export function readPlan(text: string): { ok: true; value: PlanData } | { ok: false } {
  throw new Error('not implemented')
}
