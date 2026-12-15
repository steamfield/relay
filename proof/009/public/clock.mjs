/** A single animation frame loop per visible story, with a frozen cursor on exit. */
import { settleMs } from './motion.mjs'
import { sample } from './sample.mjs'

export function settledTime(story, time) {
  const step = story.steps.find((step) => time < step.end)
  return Math.max(time, step?.settle ?? time)
}

/** Start paused. Destruction cancels pending work and invalidates retained controls. */
export function playback(story, paint, checkpoint) {
  let inspected = checkpoint?.inspected ?? false
  let time = checkpoint?.time ?? story.poster
  let poster = checkpoint?.poster ?? true
  let pending = null,
    stopAt = story.total,
    accent = null,
    last = 0,
    disposed = false
  const preference = matchMedia('(prefers-reduced-motion: reduce)')
  let since = checkpoint?.since ?? time
  const snapshot = () => ({
    time,
    poster,
    since: accent === null ? since : time,
    inspected,
    reduced: preference.matches,
  })
  function show() {
    const frame = sample(story, time)
    if (preference.matches) frame.flights = []
    paint(frame, {
      playing: pending !== null && accent === null,
      poster,
      since,
      accent,
      reduced: preference.matches,
    })
  }
  function motionChanged() {
    if (preference.matches) {
      cancel()
      if (!inspected) time = settledTime(story, time)
      since = time
    }
    show()
  }
  function cancel() {
    if (pending !== null) cancelAnimationFrame(pending)
    pending = null
    if (accent !== null) since = time
    accent = null
    stopAt = story.total
  }
  function tick(now) {
    if (disposed || pending === null) return
    const elapsed = Math.max(0, Math.min(100, now - last))
    last = now
    if (accent !== null) {
      // Finish the delivery ring without advancing the cursor into the reading pause.
      accent += elapsed
      if (accent >= settleMs) cancel()
    } else {
      time = Math.min(stopAt, time + elapsed)
      if (time === story.total) cancel()
      else if (time === stopAt) accent = 0
    }
    if (pending !== null) pending = requestAnimationFrame(tick)
    show()
  }
  function pause() {
    if (disposed || pending === null) return
    cancel()
    show()
  }
  function select(step) {
    if (disposed) return
    if (preference.matches) return seek(step.settle)
    cancel()
    poster = inspected = false
    time = step.start
    stopAt = step.settle
    // A status-only step writes at its start. Let its icon respond without a synthetic flight.
    if (time === stopAt) accent = 0
    since = time - 1
    last = performance.now()
    pending = requestAnimationFrame(tick)
    show()
  }
  function seek(ms, inspection = false) {
    if (disposed || !Number.isFinite(ms)) return
    cancel()
    inspected = inspection
    poster = false
    time = Math.max(0, Math.min(ms, story.total))
    since = time
    show()
  }
  function play(restart = false) {
    if (disposed || preference.matches || (pending !== null && accent === null)) return
    cancel()
    if (poster || restart || time === story.total) {
      time = 0
      since = -1
    }
    poster = false
    inspected = false
    last = performance.now()
    pending = requestAnimationFrame(tick)
    show()
  }
  const background = () => {
    if (document.hidden) pause()
  }
  document.addEventListener('visibilitychange', background)
  preference.addEventListener('change', motionChanged)
  // A delivery explicitly selected in step mode must survive Back and reflow.
  if (preference.matches && checkpoint && !checkpoint.reduced) motionChanged()
  else show()
  return {
    play,
    pause,
    seek,
    select,
    snapshot,
    destroy() {
      cancel()
      disposed = true
      document.removeEventListener('visibilitychange', background)
      preference.removeEventListener('change', motionChanged)
    },
  }
}
