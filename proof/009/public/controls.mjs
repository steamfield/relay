/** Present the current step and each delivery without moving the reader's controls. */
import { sample } from './sample.mjs'
import { playback } from './clock.mjs'
const seconds = (ms) => (ms / 1000).toFixed(2)
const readable = (id) => id[0].toUpperCase() + id.slice(1).replaceAll('_', ' ')

function stepButtons(element, steps, select) {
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

function simultaneous(transfers) {
  return Map.groupBy(transfers, ({ from, label, tone }) => JSON.stringify([from, label, tone])).values()
}

function deliveries(step, story, names, inspect, container) {
  const entries = step.timed.flatMap(({ depart, arrive, transfers }) => {
    const before = sample(story, depart).facts
    const after = sample(story, arrive).facts
    return Array.from(simultaneous(transfers), (batch) => {
      const { from, to, label, tone } = batch[0]
      const button = document.createElement('button')
      const route = names.get(from) + ' → ' + batch.map(({ to }) => names.get(to)).join(', ')
      button.title = 'Inspect delivery at ' + seconds(arrive) + ' s'
      const outcome = document.createElement('span')
      if (label) {
        const title = document.createElement('span')
        title.textContent = route + ' · ' + label
        outcome.className = 'outcome'
        button.append(title, outcome)
      }
      const changed = batch.length === 1 && [to, from].find((id) => before[id].state !== after[id].state)
      if (inspect) button.onclick = () => inspect(arrive)
      return {
        button,
        update(t) {
          const pending = t < arrive
          const blocked = tone === 'blocked' && !pending
          button.hidden = t < depart
          if (!label) {
            button.textContent = route + ' · ' + (pending ? 'Sending' : blocked ? 'Blocked' : 'Delivered')
            return
          }
          const facts = pending ? before : after
          const status = changed ? ' · ' + names.get(changed) + ' ' + facts[changed].state : ''
          outcome.textContent = (pending ? 'In transit' : blocked ? 'Blocked' : 'Delivered') + status
        },
      }
    })
  })
  container.replaceChildren(...entries.map((e) => e.button))
  return (t) => entries.forEach((e) => e.update(t))
}

// Size for every settled result in one layout pass, before the first frame is visible.
function reserveSpace(element, story, names) {
  const captions = element('caption')
  const messages = element('messages')
  captions.style.minHeight = messages.style.minHeight = ''
  const probes = story.steps.map((step) => {
    const caption = document.createElement('h2')
    caption.textContent = step.caption
    const list = document.createElement('div')
    list.className = 'delivery-list'
    deliveries(step, story, names, null, list)(step.settle)
    captions.after(caption)
    messages.after(list)
    return { caption, list }
  })
  const heightOf = (key) => Math.max(...probes.map((p) => p[key].getBoundingClientRect().height))
  const captionHeight = heightOf('caption'),
    messageHeight = heightOf('list')
  for (const { caption, list } of probes) {
    caption.remove()
    list.remove()
  }
  captions.style.minHeight = captionHeight + 'px'
  messages.style.minHeight = messageHeight + 'px'
}

// A tall diagram needs evidence in view even during a hold with no moving packet.
function summary(view, frame, names) {
  if (!view.nodes.some((node) => node.owners.length)) return ''
  const owners = new Map(),
    waiting = new Map(),
    free = []
  for (const node of view.nodes) {
    const fact = frame.facts[node.id]
    if (fact.owner) {
      if (!owners.has(fact.owner)) owners.set(fact.owner, [])
      owners.get(fact.owner).push(node.label + (fact.state === 'done' ? ' (done)' : ''))
    }
    if (node.owners.length && !fact.owner && fact.detail) free.push(node.label + ' · ' + fact.detail + ' · Free')
    if (fact.state === 'waiting') {
      const group = view.groups.find((g) => g.id === node.group)
      const place = group?.label || ''
      if (!waiting.has(place)) waiting.set(place, [])
      waiting.get(place).push(node.label)
    }
  }
  const held = [...owners].map(([id, nodes]) => names.get(id) + ' holds ' + nodes.join(', '))
  held.push(...free)
  if (!held.length) held.push('No locks held')
  for (const [place, nodes] of waiting) held.push((place ? place + ' · ' : '') + 'Waiting: ' + nodes.join(', '))
  return held.join('\n')
}

/** Bind the visible story, keeping control identity stable across frame changes. */
export function controls(scope, view, paint, checkpoint, open) {
  const element = (id) => scope.getElementById(id)
  const { story } = view
  const names = new Map(view.nodes.map((n) => [n.id, n.label]))
  element('player').classList.toggle(
    'with-locks',
    view.nodes.some((n) => n.owners.length),
  )
  const play = element('play'),
    time = element('time')
  const buttons = stepButtons(element, story.steps, (step) => clock.select(step))
  time.max = story.total
  element('elapsed').style.minWidth = seconds(story.total).length * 2 + 6 + 'ch'
  let previous = '',
    playing = false,
    visibleStep,
    updateDeliveries
  const clock = playback(
    story,
    (frame, mode) => {
      paint(frame, mode.since, mode.accent)
      playing = mode.playing
      time.value = frame.t
      time.style.setProperty('--progress', (frame.t / story.total) * 100 + '%')
      element('elapsed').textContent = seconds(frame.t) + ' / ' + seconds(story.total) + ' s'
      const index = story.steps.findIndex((step) => step.id === frame.step)
      const state = mode.poster ? 'Preview' : playing ? 'Playing' : frame.t === story.total ? 'Complete' : 'Paused'
      const key = [index, state, frame.outcomes.length, mode.reduced].join(':')
      if (previous === key) return
      previous = key
      const transport = play.parentElement
      const scrub = time.parentElement
      const moveFocus =
        mode.reduced && (transport.contains(scope.activeElement) || scrub.contains(scope.activeElement))
      transport.hidden = scrub.hidden = mode.reduced
      element('position').textContent = state + ' · Step ' + (index + 1) + ' of ' + buttons.length
      element('caption').textContent = frame.caption
      if (frame.step !== visibleStep) {
        visibleStep = frame.step
        updateDeliveries = deliveries(
          story.steps[index],
          story,
          names,
          (ms) => clock.seek(ms, true),
          element('messages'),
        )
        element('messages').scrollTop = 0
      }
      updateDeliveries(frame.t)
      const messages = element('messages')
      element('snapshot').textContent = summary(view, frame, names)
      const jump = element('jump')
      const subject = [...frame.outcomes, ...frame.flights]
        .reverse()
        .flatMap((t) => [t.from, t.to])
        .find((id) => view.nodes.some((n) => n.id === id && n.inside))
      jump.hidden = !subject
      jump.textContent = subject ? 'Explore ' + names.get(subject) : ''
      jump.onclick = subject ? () => open(subject) : null
      if (!messages.contains(scope.activeElement)) messages.scrollTop = messages.scrollHeight
      if (moveFocus) {
        buttons[index].focus()
        buttons[index].scrollIntoView({ block: 'center' })
      }
      buttons.forEach((b, i) => {
        b.setAttribute('aria-pressed', String(i === index))
        if (i === index) b.setAttribute('aria-current', 'step')
        else b.removeAttribute('aria-current')
      })
      element('steps').setAttribute('aria-label', mode.reduced ? 'Inspect a step' : 'Play one step')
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
  reserveSpace(element, story, names)
  element('messages').scrollTop = element('messages').scrollHeight
  play.onclick = () => (playing ? clock.pause() : clock.play())
  element('replay').onclick = () => {
    clock.pause()
    clock.play(true)
  }
  time.oninput = () => clock.seek(time.valueAsNumber)
  return clock
}
