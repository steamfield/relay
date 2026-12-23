/** Writes what a page's script needs about a plan. Kept out of the public entry, because only publishing uses it. */
import type { PlanData, Result } from '../contract.js'
import { check } from './check.js'
import { isPlanData } from './plan-data.js'
import { encode } from './wire.js'

/** Checks a plan's data and encodes it for an inert application/json script body. */
export function encodePlan(data: PlanData): Result<string> {
  return encode((input, at) => {
    check(isPlanData(input), at)
    return input
  }, data, (plan) => plan)
}
