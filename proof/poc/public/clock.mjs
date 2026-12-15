/** A single animation frame loop per visible story, with a frozen cursor on exit. */
import { sample } from './sample.mjs'

/** Start paused. Destruction cancels pending work and invalidates retained controls. */
export function playback(story, paint, checkpoint) {
  let time = checkpoint?.time ?? story.poster
  let poster = checkpoint?.poster ?? true
  let pending = null,
    last = 0,
    disposed = false
  const snapshot = () => ({ time, poster })
  const show = () => paint(sample(story, time), { playing: pending !== null, poster })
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
  function seek(ms) {
    if (disposed || !Number.isFinite(ms)) return
    pause()
    poster = false
    time = Math.max(0, Math.min(ms, story.total))
    show()
  }
  function play(restart = false) {
    if (disposed || pending !== null) return
    if (poster || restart || time === story.total) time = 0
    poster = false
    last = performance.now()
    pending = requestAnimationFrame(tick)
    show()
  }
  const background = () => {
    if (document.hidden) pause()
  }
  document.addEventListener('visibilitychange', background)
  show()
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
    },
  }
}
