/** Follows one path through a sequence, lining up simultaneous messages for playback and validation. */
import type { SequenceItem } from '../contract.js'

type StateLabel = Extract<SequenceItem, { type: 'state' }>
type Round = { type: 'round'; keys: string[] }
type Event = Round | StateLabel | { type: 'step'; id: string }
interface Path {
  events: Event[]
  stopped: boolean
}

/** The headings before each item, including pauses at the end of a branch. Only the compiler needs these. */
export type Headings = Map<SequenceItem[], Map<number, string[]>>

/** A state follows its own branch's arrival, even if a sibling has more messages. */
function together(paths: Path[]): Path {
  const rounds: string[][] = []
  const changes: Event[][] = []
  let stop = Infinity
  for (const path of paths) {
    let count = 0
    for (const event of path.events) {
      if (event.type === 'round') (rounds[count++] ??= []).push(...event.keys)
      else (changes[count] ??= []).push(event)
    }
    if (path.stopped) stop = Math.min(count, stop)
  }
  const events = changes[0] ?? []
  for (const [i, keys] of rounds.slice(0, stop).entries())
    events.push({ type: 'round', keys }, ...(changes[i + 1] ?? []))
  return { events, stopped: stop !== Infinity }
}

function inside(item: SequenceItem, headings?: Headings): Path {
  if (item.type === 'ground') return pathThrough(item.items, headings)
  if (item.type === 'block') {
    const chosen = item.branches.filter((branch) => branch.taken)
    if (item.kind === 'par') return together(chosen.map((branch) => pathThrough(branch.items, headings)))
    const events: Event[] = []
    for (const branch of chosen) {
      const path = pathThrough(branch.items, headings)
      events.push(...path.events)
      if (path.stopped || item.kind === 'break') return { events, stopped: true }
    }
    return { events, stopped: false }
  }
  if (item.type === 'message') return { events: [{ type: 'round', keys: [item.key] }], stopped: false }
  return { events: item.type === 'state' ? [item] : [], stopped: false }
}

/** Lists the events that play in order, stopping after the body of a taken break. */
export function pathThrough(items: SequenceItem[], headings?: Headings): Path {
  const events: Event[] = []
  const before = headings?.get(items)
  for (let i = 0; i <= items.length; i++) {
    for (const id of before?.get(i) ?? []) events.push({ type: 'step', id })
    if (i === items.length) break
    const path = inside(items[i], headings)
    events.push(...path.events)
    if (path.stopped) return { events, stopped: true }
  }
  return { events, stopped: false }
}

/** Lists the item lists on the chosen path, whether or not a taken break ends the story before them. */
export function takenLists(items: SequenceItem[]): SequenceItem[][] {
  const inner = items.flatMap((item) => {
    if (item.type === 'ground') return takenLists(item.items)
    if (item.type !== 'block') return []
    return item.branches.filter((branch) => branch.taken).flatMap((branch) => takenLists(branch.items))
  })
  return [items, ...inner]
}
