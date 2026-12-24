/** Limits on how long the layout of a large diagram may take. */
import assert from 'node:assert/strict'

/**
 * The limits are for a machine someone writes on. The test host's cores are slower and run a test file each, which
 * took up to a third more. Twice as much still catches a layout that tries far too many arrangements.
 */
const room = 2

/**
 * Runs some work and fails when it takes too much of the processor, whatever else the machine is doing.
 *
 * @param seconds - What it may take on a machine that does nothing else.
 */
export async function withinCpu(seconds, work) {
  const start = process.cpuUsage()
  const result = await work()
  const { user, system } = process.cpuUsage(start)
  const taken = (user + system) / 1e6
  assert.ok(taken <= seconds * room, `took ${taken.toFixed(2)} seconds of CPU, and ${seconds * room} is the most`)
  return result
}
