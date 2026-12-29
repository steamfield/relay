/** Binds the playback controls and describes the current frame. */
import { playerFor } from './playable.js'
import { names } from '../story/account.js'
import { sample, still, type Frame } from '../story/sample.js'
import { clock, type Cursor } from './clock.js'
import { deliveries } from './controls/deliveries.js'
import { track } from './controls/track.js'
import type { Controls } from './types.js'

export { reducedCheckpoint } from './clock.js'

const seconds = (ms: number) => (ms / 1000).toFixed(2)
const readable = (id: string) => id[0].toUpperCase() + id.slice(1).replaceAll('_', ' ')

const markup = `
  <div class="relay-dock">
    <div class="relay-caption">
      <div class="relay-status">
        <span class="relay-position"></span>
        <div class="relay-scrub">
          <input aria-label="Playback time in milliseconds" type="range" min="0" step="1">
          <output aria-live="off"></output>
        </div>
      </div>
      <div class="relay-headings"></div>
    </div>
    <div class="relay-transport">
      <button type="button" class="relay-play"><svg viewBox="0 0 16 16" aria-hidden="true"><path/></svg><span></span></button>
      <button type="button" class="relay-restart" title="Restart from the beginning" aria-label="Restart">
        <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 4v6h6M3 10a9 9 0 1 1 1 7"/></svg>
      </button>
    </div>
    <div class="relay-feedback">
      <button type="button" class="relay-jump" hidden></button>
      <div class="relay-holds"></div>
      <div class="relay-deliveries"></div>
    </div>
  </div>
  <div class="relay-steps" role="group">
    <button type="button" aria-label="Previous step" title="Previous step">
      <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M15 5 8 12 15 19"/></svg>
    </button>
    <button type="button" aria-label="Next step" title="Next step">
      <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9 5 16 12 9 19"/></svg>
    </button>
  </div>`

/** Bind native controls once. Only the time display and signal need frame-rate updates. */
export const controls: Controls = (host, view, paint, options) => {
  const story = view.story!
  const labels = names(view)
  const events = new AbortController()
  const { signal } = events
  host.setAttribute('role', 'group')
  host.setAttribute('aria-label', 'Playback')
  host.innerHTML = markup
  const element = (name: string) => host.querySelector<HTMLElement>('.relay-' + name)!
  const play = element('play')
  const position = element('position')
  const slider = host.querySelector('input')!
  const elapsed = host.querySelector('output')!
  const steps = element('steps')
  const [prev, next] = Array.from(steps.querySelectorAll('button'))
  const messages = element('deliveries')
  const jump = element('jump')
  slider.max = String(story.total)
  elapsed.style.minWidth = seconds(story.total).length * 2 + 6 + 'ch'

  const type = playerFor(view)
  const { automatic } = story
  // Dozens of messages have no room for a button each, so the slider takes the place of the steps.
  if (automatic) {
    next.before(slider)
    slider.setAttribute('aria-label', 'Message')
    slider.addEventListener('keydown', (event) => {
      const i = displayed()
      const last = story.steps.length - 1
      const keys: Record<string, number> = {
        ArrowLeft: i - 1, ArrowDown: i - 1, ArrowRight: i + 1, ArrowUp: i + 1, Home: 0, End: last,
      }
      if (!Object.hasOwn(keys, event.key)) return
      event.preventDefault()
      const step = story.steps[keys[event.key]]
      if (step) player.seek(step.start)
    }, { signal })
  }
  function stop(step: (typeof story.steps)[number]) {
    const button = document.createElement('button')
    button.type = 'button'
    button.textContent = readable(step.id)
    button.setAttribute('aria-label', button.textContent)
    button.title = step.caption
    button.className = 'relay-stop'
    button.addEventListener('click', () => player.run(step), { signal })
    steps.insertBefore(button, next)
    return button
  }

  // All captions occupy the same grid cell. The longest one reserves its own space on resize.
  const entries = story.steps.map((step) => {
    const button = automatic ? undefined : stop(step)
    const heading = document.createElement('h2')
    heading.textContent = step.caption
    element('headings').append(heading)
    const list = deliveries(view, labels, step, (t) => player.inspect(t), signal)
    return { button, heading, list }
  })

  const line = !automatic && track(steps, story, (time) => player.seek(time), signal)

  const total = automatic
    ? story.steps.flatMap(({ timed }) => timed.flatMap(({ transfers }) => transfers)).length
    : entries.length
  const length = automatic && total < view.edges.length
    ? total + ' of ' + view.edges.length + ' messages on this path'
    : total + (automatic ? ' message' : ' step') + (total === 1 ? '' : 's')

  let previous = ''
  let playing = false
  let current: number | undefined
  let target: string | undefined
  // The whole still borrows the first caption and reserves its deliveries before any have left.
  const displayed = () => Math.max(0, current!)
  function showStep(index: number) {
    current = index
    if (automatic) slider.setAttribute('aria-valuetext', story.steps[displayed()].caption)
    element('headings').classList.toggle('relay-quiet', index < 0)
    // Keep the controls in the tab order even at the ends of the story.
    prev.setAttribute('aria-disabled', String(index <= 0))
    next.setAttribute('aria-disabled', String(index === entries.length - 1))
    entries.forEach(({ button, heading }, i) => {
      heading.style.visibility = i === displayed() ? 'visible' : 'hidden'
      if (!button) return
      const selected = i === index
      button.setAttribute('aria-pressed', String(selected))
      if (selected) button.setAttribute('aria-current', 'step')
      else button.removeAttribute('aria-current')
    })
    messages.style.visibility = index < 0 ? 'hidden' : ''
    messages.replaceChildren(...entries[displayed()].list.map((d) => d.button))
  }

  let selected: string | null = null
  let lastTime: number | undefined
  function reportStep(cursor: Cursor, frame: Frame, wasPlaying: boolean) {
    const time = cursor.poster ? undefined : cursor.time
    const stopped = !playing && (wasPlaying || time !== lastTime)
    lastTime = time
    // A one-step run names its destination on the first frame. Keep it during the journey.
    if (playing && !cursor.step && cursor.time > 0 && !frame.settled) return
    const finished = frame.settled ? frame.step : story.steps.findLast((s) => s.settleAt <= cursor.time)?.id
    const step = cursor.poster ? null : cursor.step ?? finished ?? null
    // The first frame of a one-step run, also when a reader plays the same step again.
    const alone = playing && !!cursor.step
    if (!stopped && !alone && step === selected) return
    selected = step
    host.dispatchEvent(new CustomEvent('relay-select', { bubbles: true, detail: { step, alone } }))
  }

  function update(cursor: Cursor) {
    const { poster, reduced, time } = cursor
    const frame = poster ? still(view) : sample(view, time)
    const shown = frame.t
    if (reduced) frame.flights = []
    paint(frame, cursor)
    if (signal.aborted) return
    const wasPlaying = playing
    playing = cursor.playing
    const timeText = seconds(shown) + ' / ' + seconds(story.total) + ' s'
    slider.value = String(Math.floor(shown))
    if (line) line(shown)
    elapsed.textContent = timeText
    const state = poster ? 'Preview' : playing ? 'Playing' : time === story.total ? 'Complete' : 'Paused'
    const key = [frame.step, state, frame.outcomes.length, reduced].join(':')
    if (key !== previous) {
      previous = key
      showStatus(frame, state, cursor)
    }
    if (!signal.aborted) reportStep(cursor, frame, wasPlaying)
  }

  function showStatus(frame: Frame, state: string, { reduced, poster, time }: Cursor) {
    const index = story.steps.findIndex((step) => step.id === frame.step)
    const transport = element('transport')
    const scrub = element('scrub')
    const root = host.getRootNode() as ShadowRoot | Document
    const focusStep = reduced && [transport, scrub, slider].some((control) => control.contains(root.activeElement))
    transport.hidden = scrub.hidden = slider.hidden = reduced
    position.textContent = index < 0
      ? length
      : state + (automatic ? ' · ' : ' · Step ') + (index + 1) + ' of ' + entries.length
    steps.setAttribute('aria-label', reduced ? 'Inspect a step' : 'Play one step')
    if (current !== index) showStep(index)
    for (const entry of entries[displayed()].list) entry.update(frame.t)
    if (type.summary) element('holds').innerHTML = type.summary(view, frame.facts, frame)
    target = [...frame.outcomes, ...frame.flights]
      .reverse()
      .flatMap((t) => [t.from, t.to])
      .find((id) => [...view.nodes, ...view.groups].some((part) => part.id === id && part.inside))
    jump.hidden = !target || !options.open
    jump.textContent = target ? 'Explore ' + labels.get(target) : ''
    const label = poster ? 'Play from start' : playing ? 'Pause' : time === story.total ? 'Replay' : 'Continue'
    play.querySelector('span')!.textContent = label
    play.querySelector('path')!.setAttribute('d', playing ? 'M3 2H7V14H3ZM10 2H14V14H10Z' : 'M3 1 15 8 3 15Z')
    if (focusStep) (entries[index]?.button ?? next).focus()
    revealLatest()
  }

  function revealLatest() {
    const root = host.getRootNode() as ShadowRoot | Document
    if (messages.contains(root.activeElement)) return
    const latest = entries[current!]?.list.findLast(({ button }) => !button.style.visibility)?.button
    if (latest) messages.scrollTop = latest.offsetTop + latest.offsetHeight - messages.clientHeight + 3
  }
  // Playback holds when the drawing and its controls have both left the screen, whichever comes first on it.
  const player = clock(host.closest<HTMLElement>('.relay-stage') ?? host, story, options, update)
  const resize = new ResizeObserver(revealLatest)
  resize.observe(messages)
  function adjacent(delta: number) {
    const step = story.steps[current! + delta]
    if (step) player.run(step)
  }
  prev.addEventListener('click', () => adjacent(-1), { signal })
  next.addEventListener('click', () => adjacent(1), { signal })
  play.addEventListener('click', () => (playing ? player.pause() : player.play()), { signal })
  element('restart').addEventListener('click', player.replay, { signal })
  slider.addEventListener('input', () => player.seek(slider.valueAsNumber), { signal })
  jump.addEventListener('click', () => target && options.open?.(target), { signal })
  const { play: start, pause, replay, seek, select, snapshot } = player
  return {
    play: start,
    pause,
    replay,
    seek,
    select,
    snapshot,
    destroy() {
      player.destroy()
      events.abort()
      resize.disconnect()
      host.replaceChildren()
    },
  }
}
