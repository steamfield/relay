/** Says how far the story of a sequence has come, for its drawing. No geometry and no timers. */
import type { Moment, View } from '../contract.js'
import type { Frame } from './sample.js'

/** Sorts messages and state labels by what has happened to them. It is null when the frame shows the whole still. */
export function momentOf(view: View, frame: Frame): Moment {
  const steps = view.story?.steps ?? []
  const index = steps.findIndex((step) => step.id === frame.step)
  if (index < 0) return null
  const past = steps.slice(0, index).flatMap((step) => step.timed)
  const arrived = steps[index].timed.filter((phase) => phase.arrive <= frame.t)
  return {
    step: steps[index].id,
    facts: frame.facts,
    past: past.flatMap((phase) => phase.transfers.map((transfer) => transfer.key)),
    current: [...frame.outcomes, ...frame.flights].map((transfer) => transfer.key),
    states: [...past, ...arrived].flatMap((phase) => phase.states ?? []),
  }
}
