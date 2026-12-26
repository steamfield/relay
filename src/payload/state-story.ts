/** Replays a published state story, checking the phases the author wrote and the ones Relay added. */
import type { Diagram, Transfer } from '../contract.js'
import { arrive, begin, canLeave, depart, follow, type Place } from '../story/states.js'
import { check, unique } from './check.js'
import { flowchartLimits, stateStoryLimits } from '../limits.js'

const markOf = (view: Diagram, id: string) => view.nodes.find((node) => node.id === id)?.mark

/** @throws Invalid if one send leaves from nowhere or ends another sender's composite state. */
function checkSenders(view: Diagram, before: Place, sends: Transfer[], at: string) {
  unique(sends.map((send) => send.from), at)
  for (const send of sends) {
    check(markOf(view, send.from) !== 'fork' && canLeave(view, before, send.from), at)
    if (sends.length === 1) continue
    const remaining = depart(view, before, [send])
    for (const other of sends) {
      // A cancelled region takes back its arrival at a join.
      if (other === send || markOf(view, other.to) === 'join') continue
      check(canLeave(view, remaining, other.from), at)
    }
  }
}

/**
 * Checks each move against the last place reached, including across steps.
 * @throws Invalid if the story could not have been played as published.
 */
export function checkStateStory(view: Diagram) {
  const marks = view.nodes.filter((node) => node.mark || node.attached).length
  check(marks <= stateStoryLimits.marks && view.nodes.length - marks <= stateStoryLimits.states, '$.nodes')
  let place: Place | undefined
  for (const [i, { timed }] of (view.story?.steps ?? []).entries()) {
    const at = '$.story.steps[' + i + '].timed'
    let added: Transfer[][] = []
    let written = 0
    for (const [j, { transfers, writes }] of timed.entries()) {
      const here = at + '[' + j + ']'
      check(!writes.length, here + '.writes')
      const path = here + '.transfers'
      check(transfers.every((send) => !send.reverse && !send.label && !send.tone), path)
      const expected = added.shift()
      if (expected) {
        // The shared route check already ties each key to both ends of its arrow.
        check(expected.length === transfers.length, path)
        check(expected.every((send, k) => send.key === transfers[k].key), path)
        continue
      }
      if (!transfers.length) continue
      written++
      check(written <= flowchartLimits.story.phases, at)
      const before = place ?? begin(view, transfers[0].from)
      checkSenders(view, before, transfers, path)
      const after = arrive(view, depart(view, before, transfers), transfers)
      const next = follow(view, after, timed.length - j - 1)
      added = next.phases
      place = next.place
    }
    check(!added.length && !view.nodes.some((node) => node.mark === 'choice' && place?.now.has(node.id)), at)
  }
}
