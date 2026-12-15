import type { Facts, Write } from '../contract.js'
/** Copy changed records only. Other facts may belong to an earlier checkpoint. */
export function apply(facts: Facts, writes: Write[]) {
  for (const write of writes) {
    const [id, field, value, detail] = write
    facts[id] = field === 'state' ? { ...facts[id], state: value, detail } : { ...facts[id], owner: value }
  }
}
