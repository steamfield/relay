/** Present the current step and each delivery without moving the reader's controls. */
import { playback } from './clock.mjs'
const element = (id) => document.getElementById(id)
const seconds = (ms) => (ms / 1000).toFixed(2)
const readable = (id) => id[0].toUpperCase() + id.slice(1).replaceAll('_', ' ')

function stepButtons(steps, select) {
  const bar = element('steps')
  const buttons = steps.map((step, index) => {
    const button = document.createElement('button')
    button.textContent = readable(step.id)
    button.title = step.caption
    button.dataset.number = String(index + 1).padStart(2, '0')
    button.onclick = () => select(step)
    return button
  })
  bar.replaceChildren(...buttons)
  return buttons
}

function deliveries(step, names, inspect) {
  const entries = step.timed.flatMap(({ depart, arrive, transfers }) =>
    transfers.map((transfer) => {
      const { from, to, label, tone } = transfer
      const button = document.createElement('button')
      const route = names.get(from) + ' → ' + names.get(to)
      button.title = 'Inspect delivery at ' + seconds(arrive) + ' s'
      button.onclick = () => inspect(arrive)
      return {
        button,
        update(t) {
          const pending = t < arrive
          const outcome = tone === 'blocked' && !pending ? ' (blocked)' : ''
          button.hidden = t < depart
          button.textContent = route + ' · ' + (label || (pending ? 'Sending' : 'Delivered')) + outcome
        },
      }
    }),
  )
  element('messages').replaceChildren(...entries.map((e) => e.button))
  return (t) => entries.forEach((e) => e.update(t))
}

/** Bind the visible story, keeping control identity stable across frame changes. */
export function controls(view, paint, checkpoint) {
  const { story } = view
  const names = new Map(view.nodes.map((n) => [n.id, n.label]))
  const play = element('play'),
    time = element('time')
  const buttons = stepButtons(story.steps, (step) => clock.seek(step.settle))
  time.max = story.total
  let previous = '',
    playing = false,
    visibleStep,
    updateDeliveries
  const clock = playback(
    story,
    (frame, mode) => {
      paint(frame)
      playing = mode.playing
      time.value = frame.t
      time.style.setProperty('--progress', (frame.t / story.total) * 100 + '%')
      element('elapsed').textContent = seconds(frame.t) + ' / ' + seconds(story.total) + ' s'
      const index = story.steps.findIndex((step) => step.id === frame.step)
      const state = mode.poster ? 'Preview' : playing ? 'Playing' : frame.t === story.total ? 'Complete' : 'Paused'
      const key = [index, state, frame.outcomes.length].join(':')
      if (previous === key) return
      previous = key
      element('position').textContent = state + ' · Step ' + (index + 1) + ' of ' + buttons.length
      element('caption').textContent = frame.caption
      if (frame.step !== visibleStep) {
        visibleStep = frame.step
        updateDeliveries = deliveries(story.steps[index], names, (ms) => clock.seek(ms))
      }
      updateDeliveries(frame.t)
      buttons.forEach((b, i) => b.setAttribute('aria-pressed', String(i === index)))
      play.querySelector('span').textContent = mode.poster
        ? 'Play from start'
        : playing
          ? 'Pause'
          : frame.t === story.total
            ? 'Replay'
            : 'Continue'
      play.querySelector('path').setAttribute('d', playing ? 'M3 2H7V14H3ZM10 2H14V14H10Z' : 'M3 1 15 8 3 15Z')
    },
    checkpoint,
  )
  play.onclick = () => (playing ? clock.pause() : clock.play())
  element('replay').onclick = () => {
    clock.pause()
    clock.play(true)
  }
  time.oninput = () => clock.seek(time.valueAsNumber)
  return clock
}
