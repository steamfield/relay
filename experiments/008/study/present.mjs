/** Present one fixed mode. Only the playback treatment can load the clock. */
import { figure } from './figure.mjs'
import { current, transcript } from './text.mjs'
import { sample } from './sample.mjs'

const [name, mode] = location.pathname.slice(1).split('/')
const get = (id) => document.getElementById(id)
const response = await fetch('/' + name + '.json')
if (!response.ok) throw Error('Could not load ' + name + ' (' + response.status + ')')
const story = await response.json()
const { timeline } = story
const names = Object.fromEntries(story.nodes.map((n) => [n.id, n.label]))
document.querySelector('h1').textContent = { rr: 'rr', foreman: 'Foreman', billing: 'Billing' }[name]
transcript(get('sequence'), timeline.steps, names)
const project = figure(get('map'), story, names)
const controls = get('controls')
const button = (label, action) => {
  const b = document.createElement('button')
  b.textContent = label
  b.onclick = action
  controls.append(b)
  return b
}
let previous, play, clock, elapsed, playing
const steps = new Map()
function paint(frame, settings = {}) {
  project(frame)
  if (play) {
    if (settings.reduced && document.activeElement === play) steps.get(frame.step).focus()
    playing = settings.playing
    get('caption').setAttribute('aria-live', playing ? 'off' : 'polite')
    play.hidden = elapsed.hidden = settings.reduced
    play.textContent = playing
      ? 'Pause'
      : settings.poster
        ? 'Play'
        : frame.t === timeline.total
          ? 'Replay'
          : 'Continue'
    elapsed.textContent = (frame.t / 1000).toFixed(2) + ' s'
  }
  const key = frame.step + '/' + frame.outcomes.length
  if (previous === key) return
  previous = key
  get('caption').textContent = frame.caption
  current(get('events'), frame, names)
  for (const [id, b] of steps) {
    b.setAttribute('aria-pressed', String(frame.step === id))
    if (id === frame.step) b.setAttribute('aria-current', 'step')
    else b.removeAttribute('aria-current')
  }
}

if (mode === 'playback') {
  play = button('Play', () => (playing ? clock.pause() : clock.play()))
  elapsed = document.createElement('span')
  controls.append(elapsed)
}
if (mode !== 'still') {
  for (const { id, settle } of timeline.steps) {
    const label = id[0].toUpperCase() + id.slice(1)
    steps.set(
      id,
      button(label, () => (clock ? clock.seek(settle) : paint(sample(timeline, settle)))),
    )
  }
}
if (mode === 'playback') {
  const { playback } = await import('./clock.mjs')
  clock = playback(timeline, paint)
} else paint(sample(timeline, timeline.poster))
