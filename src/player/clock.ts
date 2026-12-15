import { createPlaybackGate } from '@steamfield/ui/playback'
import { failure, success, type Story, type Step, type Result } from '../contract.js'
import type { Checkpoint, Controller, Internal } from './types.js'

export type Cursor = Checkpoint & {
  playing: boolean
  reduced: boolean
  since: number
  accent: number | null
}

/** Hidden views also settle when motion switches off, without starting their clocks. */
export function reducedCheckpoint(story: Story, point: Checkpoint): Checkpoint {
  if (point.poster || point.inspected || point.complete) return { ...point, reduced: true }
  const step =
    story.steps.find((s) => s.id === point.step) ??
    story.steps.find((s) => point.time < s.end) ??
    story.steps.at(-1)!
  return { ...point, time: Math.max(step.settleAt, point.time), step: step.id, reduced: true }
}

/** The gate owns visibility and elapsed time. A one-step run spends its last 300 ms
 * completing the arrival accent while the cursor remains at the final delivery. */
export function clock(
  sentinel: HTMLElement,
  story: Story,
  options: Internal,
  paint: (cursor: Cursor) => void,
): Controller & { run(step: Step): Result<void>; inspect(ms: number): Result<void> } {
  const gate = createPlaybackGate(sentinel, {
    autoStart: false,
    leaveGraceMs: 0,
    reducedPolicy: 'hold',
    duration: story.total + 3000,
  })
  let dead = false
  let changing = false
  let reduced = gate.getState().reduced
  let autoplay = !!options.autoplay && !options.checkpoint && !reduced
  let loop = !!options.loop && !reduced
  let running = false
  let stop: Step | undefined
  let point: Checkpoint = options.checkpoint ?? { time: 0, poster: true }
  if (reduced) point = reducedCheckpoint(story, point)
  let since = point.time
  gate.seek(point.time)

  function show(accent: number | null = null) {
    paint({ ...point, playing: running && accent === null, since, accent, reduced })
  }

  // Each gate command synchronously publishes state. Commit a new cursor only once.
  function move(next: Checkpoint, play: boolean, until?: Step) {
    autoplay = false
    changing = true
    try {
      gate.pause()
      gate.seek(next.time)
      stop = until
      running = play
      point = next
      since = next.time - (until || (play && !next.time) ? 1 : 0)
      if (play) gate.play()
    } finally {
      changing = false
    }
    show(stop?.settleAt === next.time ? 0 : null)
  }

  function update() {
    if (dead || changing) return
    const state = gate.getState()
    if (state.reduced !== reduced) {
      reduced = state.reduced
      if (reduced) {
        loop = false
        move(reducedCheckpoint(story, point), false)
      } else show()
      return
    }
    if (autoplay && state.inView && state.tabVisible) {
      move({ time: 0, poster: false }, true)
      return
    }
    if (!running) return
    const t = state.elapsed
    if (stop && t >= stop.settleAt) {
      point = { time: stop.settleAt, poster: false, step: stop.id }
      const elapsed = t - stop.settleAt
      if (elapsed < 300) show(elapsed)
      else move(point, false)
    } else if (t >= story.total && (!loop || state.complete)) {
      if (loop) move({ time: 0, poster: false }, true)
      else move({ time: story.total, poster: false, complete: true }, false)
    } else {
      point = { time: Math.min(story.total, t), poster: false }
      show()
    }
  }

  function stale() {
    return failure('E_LIFECYCLE', 'This player has been removed.', 'Use the current player.')
  }

  const unsubscribe = gate.subscribe(update)
  try {
    show()
    update()
  } catch (cause) {
    unsubscribe()
    gate.destroy()
    throw cause
  }
  return {
    snapshot: () => ({ ...point, reduced }),
    play() {
      if (dead) return stale()
      if (!reduced && (!running || stop?.settleAt === point.time))
        move({ time: point.poster || point.time === story.total ? 0 : point.time, poster: false }, true)
      return success(undefined)
    },
    replay() {
      if (dead) return stale()
      if (!reduced) move({ time: 0, poster: false }, true)
      return success(undefined)
    },
    pause() {
      if (dead) return stale()
      move(point, false)
      return success(undefined)
    },
    seek(ms) {
      if (dead) return stale()
      if (!Number.isFinite(ms)) return failure('E_INPUT', 'Invalid playback time.', 'Use finite milliseconds.')
      const time = Math.max(0, Math.min(story.total, ms))
      move({ time, poster: false, complete: time === story.total }, false)
      return success(undefined)
    },
    inspect(time) {
      if (dead) return stale()
      move({ time, poster: false, inspected: true }, false)
      return success(undefined)
    },
    select(id) {
      if (dead) return stale()
      if (typeof id !== 'string' || !id) return failure('E_INPUT', 'Missing step ID.', 'Supply a step name.')
      const step = story.steps.find((s) => s.id === id)
      if (!step) return failure('E_REFERENCE', 'Unknown step.', 'Choose a declared step.')
      move({ time: step.settleAt, poster: false, step: id, inspected: true }, false)
      return success(undefined)
    },
    run(step) {
      if (dead) return stale()
      if (reduced) return this.select(step.id)
      move({ time: step.start, poster: false, step: step.id }, true, step)
      return success(undefined)
    },
    destroy() {
      if (dead) return
      dead = true
      unsubscribe()
      gate.destroy()
    },
  }
}
