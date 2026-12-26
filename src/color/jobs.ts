/** Says which color a part earns from its job, and which ground a group gets from its parts. */
import type { Group, Part, View } from '../contract.js'
import { partsWithin } from '../groups.js'

/** The jobs that have a color of their own. */
export type Job = 'store' | 'gateway' | 'later'

/** The color a part earns from its shape or authored kind. Names are never used to guess. */
export function job(n: Part): Job | undefined {
  if (n.shape === 'note') return undefined
  if (n.kind === 'gateway') return 'gateway'
  if (n.shape === 'pipe' || n.kind === 'queue' || n.kind === 'worker') return 'later'
  return n.shape === 'cylinder' ? 'store' : undefined
}

/** A group takes the pale version of the color most of its members carry. */
export function ground(group: Group, { nodes, groups }: View) {
  const members = partsWithin(groups, group.id)
  const jobs = nodes.filter((n) => members.includes(n.id) && n.shape !== 'note').map(job)
  const most = (kind: Job) => jobs.filter((j) => j === kind).length * 2 > jobs.length
  return most('later') ? 'laterGround' : most('store') ? 'storeGround' : 'workGround'
}
