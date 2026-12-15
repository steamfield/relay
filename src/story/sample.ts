import { failure, freeze, success, type Result, type Facts, type View, type Transfer } from '../contract.js'
import { apply } from './writes.js'

export interface Frame {
  t: number
  step: string | null
  caption: string
  settled: boolean
  facts: Facts
  outcomes: Transfer[]
  flights: (Transfer & { progress: number; routeOffset: number })[]
}

/** Read at most one step, including all arrivals at the requested millisecond. */
export function sample(view: View, t: number): Frame {
  const { story } = view
  if (!story) {
    const facts = Object.fromEntries(
      view.nodes.map((n) => [n.id, { state: 'idle' as const, detail: '', owner: null }]),
    )
    return { t: 0, step: null, caption: '', settled: true, facts, outcomes: [], flights: [] }
  }
  t = Math.max(0, Math.min(t, story.total))
  const step = story.steps.find((step) => t < step.end) ?? story.steps.at(-1)!
  const facts = { ...step.checkpoint }
  const outcomes: Transfer[] = []
  let flights: Frame['flights'] = []
  for (const phase of step.timed) {
    if (t >= phase.arrive) {
      apply(facts, phase.writes)
      outcomes.push(...phase.transfers)
      continue
    }
    const progress = (t - phase.depart) / (phase.arrive - phase.depart)
    flights = phase.transfers.map((transfer) => ({
      ...transfer,
      progress,
      routeOffset: transfer.reverse ? 1 - progress : progress,
    }))
    break
  }
  return { t, step: step.id, caption: step.caption, settled: t >= step.settleAt, facts, outcomes, flights }
}

/** Seek a parsed or prepared view without advancing playback. */
export function frameAt(view: View, time: number): Result<Frame> {
  if (
    !Number.isFinite(time) ||
    !Array.isArray(view?.nodes) ||
    !view.nodes.length ||
    (view.story !== null && !view.story?.steps?.length)
  )
    return failure(
      'E_INPUT',
      'Expected a compiled view and a finite time.',
      'Use milliseconds and a successful compilation.',
    )
  try {
    return success(freeze(sample(view, time)))
  } catch (cause) {
    return failure('E_INPUT', 'Invalid timeline.', 'Recompile the view.', { cause })
  }
}

/** Select a settled step by ID. Omission selects the poster. */
export function outcome(view: View, step?: string): Result<Frame> {
  if (!Array.isArray(view?.nodes) || (step !== undefined && (typeof step !== 'string' || !step)))
    return failure('E_INPUT', 'Invalid view or step.', 'Use a compiled view and a step ID.')
  if (step === undefined) return frameAt(view, view.story?.poster ?? 0)
  const selection = Array.isArray(view.story?.steps) && view.story.steps.find((s) => s?.id === step)
  if (!selection)
    return failure('E_REFERENCE', 'Unknown step.', 'Choose a declared step or omit the step for the poster.')
  return frameAt(view, selection.settleAt)
}
