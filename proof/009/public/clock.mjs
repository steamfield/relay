/** A single animation frame loop per visible story, with a frozen cursor on exit. */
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
    last = 0,
    disposed = false
  const preference = matchMedia('(prefers-reduced-motion: reduce)')
  let since = checkpoint?.since ?? time
  const snapshot = () => ({ time, poster, since, inspected, reduced: preference.matches })
  function show() {
    const frame = sample(story, time)
    if (preference.matches) frame.flights = []
    paint(frame, { playing: pending !== null, poster, since, reduced: preference.matches })
  }
  function motionChanged() {
    if (preference.matches) {
      if (pending !== null) cancelAnimationFrame(pending)
      pending = null
      if (!inspected) time = settledTime(story, time)
      since = time
    }
    show()
  }
  function tick(now) {
    if (disposed || pending === null) return
    time = Math.min(story.total, time + Math.max(0, Math.min(100, now - last)))
    last = now
    pending = time < story.total ? requestAnimationFrame(tick) : null
    show()
  }
  function pause() {
    if (disposed || pending === null) return
    cancelAnimationFrame(pending)
    pending = null
    show()
  }
  function seek(ms, inspection = false) {
    if (disposed || !Number.isFinite(ms)) return
    pause()
    inspected = inspection
    poster = false
    time = Math.max(0, Math.min(ms, story.total))
    since = time
    show()
  }
  function play(restart = false) {
    if (disposed || pending !== null || preference.matches) return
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
    snapshot,
    destroy() {
      if (pending !== null) cancelAnimationFrame(pending)
      disposed = true
      pending = null
      document.removeEventListener('visibilitychange', background)
      preference.removeEventListener('change', motionChanged)
    },
  }
}
