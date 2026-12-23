/** Plays a sequence. A page loads this file only when it has one. */
import { heading, insideText, oneLine, type Diagram, type Facts, type State, type Route, type Transfer } from '../contract.js'
import { messageLine } from '../outline.js'
import { sequenceScene } from '../payload/sequence-scene.js'
import { marks } from '../render/glyphs.js'
import { conversation } from '../render/sequence.js'
import { stateWords } from '../sequence-words.js'
import type { Motion } from './motion.js'
import type { Playable } from './playable.js'

function names(scene: Diagram, facts: Facts) {
  const row = document.createElement('div')
  row.className = 'relay-names'
  const { nodes } = scene
  const writes = scene.story!.steps.flatMap((step) => step.timed.flatMap((phase) => phase.writes))
  const { width, sequence } = scene.layouts.compact
  const stagger = sequence!.names === 'staggered'
  row.style.width = width + 'px'
  // Two participants can leave an empty column to the right of the last lifeline.
  if (nodes.length === 2) {
    const [first, second] = sequence!.lines
    row.style.paddingRight = Math.max(0, width - 2 * Math.abs(second.x - first.x)) + 'px'
  }
  row.style.gridTemplateColumns = `repeat(${nodes.length + Number(stagger)},1fr)`
  // A box can leave the step's rows, and it has to stay in sight to open.
  const opening = scene.groups.filter((group) => group.inside).map((group) => {
    const members = nodes.flatMap(({ id }, i) => group.nodes.includes(id) ? [i + 1] : [])
    return { group, start: Math.min(...members), last: Math.max(...members) }
  })
  for (const { group, start, last } of opening) {
    const cell = document.createElement('div')
    // Staggered names reach half a column further, unless the next box starts there.
    const end = last + (stagger && !opening.some((next) => next.start === last + 1) ? 2 : 1)
    cell.className = 'relay-frame-name'
    cell.dataset.pin = group.id
    cell.style.gridArea = `1 / ${start} / 2 / ${end}`
    cell.textContent = heading(group)
    row.append(cell)
  }
  const top = opening.length ? 2 : 1
  for (const [i, part] of nodes.entries()) {
    const cell = document.createElement('div')
    cell.className = 'relay-name'
    cell.dataset.pin = part.id
    cell.toggleAttribute('data-outside', part.outside)
    cell.dataset.kind = part.kind
    cell.style.gridColumn = i + 1 + ' / span ' + (stagger ? 2 : 1)
    cell.style.gridRow = String(top + (stagger ? i % 2 : 0))
    cell.textContent = part.label
    const { state, detail } = facts[part.id]
    cell.dataset.state = state
    const states = document.createElement('div')
    states.className = 'relay-pin-states'
    states.append(pinState(state, detail))
    for (const [id, field, value, reason] of writes) {
      if (field === 'state' && id === part.id && (value !== state || reason !== detail))
        states.append(pinState(value, reason, true))
    }
    cell.append(states)
    if (part.inside) cell.append(words(insideText(part.inside)))
    row.append(cell)
  }
  return row
}

// Generated words reserve the same space without adding future states to the readable text.
function pinState(state: State, detail: string, reserve = false) {
  const block = document.createElement('div')
  function add(line: HTMLElement, text: string) {
    if (reserve) line.dataset.reserve = text
    else line.append(text)
    block.append(line)
  }
  if (state !== 'idle') {
    const status = document.createElement('span')
    status.innerHTML = `<svg aria-hidden="true" width="12" height="12"><path d="${marks[state]}"/></svg>`
    add(status, stateWords(state, ''))
  }
  if (detail) add(document.createElement('small'), detail)
  return block
}

function words(text: string) {
  const line = document.createElement('small')
  line.textContent = text
  return line
}

/** A separate viewport keeps the key below the last visible row without exposing the next row under it. */
function crop(svg: SVGSVGElement, height: number, top: number, bottom: number) {
  const width = svg.viewBox.baseVal.width
  const legend = svg.querySelector('[data-legend]')
  // A scrolling conversation already has its key in a separate, sticky drawing.
  if (legend) {
    const key = svg.cloneNode(false) as SVGSVGElement
    key.removeAttribute('id')
    key.removeAttribute('data-layout')
    const space = svg.viewBox.baseVal.height - height
    key.setAttribute('viewBox', [0, height, width, space].join(' '))
    key.setAttribute('height', String(space))
    key.append(legend)
    svg.after(key)
  }
  svg.setAttribute('viewBox', [0, top, width, bottom - top].join(' '))
  svg.setAttribute('height', String(bottom - top))
}

const motion: Motion = (scene, first, fly, arrival) => {
  const edges = new Map(scene.edges.map((edge) => [edge.id, edge]))
  function roundTrip(key: string) {
    const { ends } = edges.get(key)!
    return ends?.from === 'arrow' && ends.to === 'arrow'
  }
  // A message to oneself has the same sender either way, so only its arrow says where it ends.
  function sent(t: Transfer) {
    const { from, to, ends } = edges.get(t.key)!
    return from === to && ends && ends.from !== 'none' && ends.to === 'none' ? { ...t, reverse: true } : t
  }
  for (const t of first.outcomes.map(sent)) {
    const ring = arrival(roundTrip(t.key) ? { ...t, reverse: !t.reverse } : t)
    ring.setAttribute('r', '4')
  }
  const paths = first.flights.map(sent).map((t) => {
    // The renderer colors the whole message. A solid trail would cover a dotted reply.
    const move = fly(t, false)
    if (!roundTrip(t.key))
      return (progress: number) => move(t.reverse ? 1 - progress : progress, progress, t.reverse)
    return (progress: number) => {
      const back = progress >= 0.5
      const leg = back ? 2 * progress - 1 : 2 * progress
      move(back ? 1 - leg : leg, leg, back)
    }
  })
  return (frame) => frame.flights.forEach((t, i) => paths[i](t.progress))
}

function labelLines(svg: SVGSVGElement, { label }: Route) {
  if (!label) return []
  return (label.lines ?? ['']).flatMap((_, i) => {
    const selector = `:scope > text[x="${label.x}"][y="${label.y + i * messageLine}"]`
    return [...svg.querySelectorAll<SVGTextElement>(selector)]
  })
}

const dotRadius = 6

function messageSpan(from: number, to: number, lines: SVGTextElement[], width: number, half: number) {
  const boxes = lines.map((line) => line.getBBox())
  const first = Math.min(from, to)
  const last = Math.max(from, to)
  const start = Math.min(first - dotRadius, ...boxes.map((box) => box.x))
  const end = Math.max(last + dotRadius, ...boxes.map((box) => box.x + box.width))
  // Include both pinned names when there's room beyond the lifelines.
  const left = Math.min(start, first - half)
  const right = Math.max(end, last + half)
  return right - left <= width ? { start: left, end: right } : { start, end }
}

const follow: NonNullable<Playable['follow']> = (scene, map) => {
  const geometry = scene.layouts.compact
  if (geometry.sequence?.names !== 'scroll') return
  const half = geometry.width / scene.nodes.length / 2
  const routes = new Map(geometry.routes.map((route) => [route.key, route]))
  const columns = new Map(geometry.sequence.lines.map((line) => [line.part, line.x]))
  let step: string | null = null
  let left = 0
  let manual = false
  return (frame, svg) => {
    const width = map.clientWidth
    if (!width || !frame.step || svg.dataset.layout !== 'compact' || width >= geometry.width) return
    manual = step === frame.step && (manual || left !== map.scrollLeft)
    step = frame.step
    left = map.scrollLeft
    const current = frame.flights[0] ?? frame.outcomes.at(-1)
    const phases = scene.story!.steps.find((s) => s.id === frame.step)!.timed
    for (const message of phases.flatMap((phase) => phase.transfers)) {
      const from = columns.get(message.from)!
      const to = columns.get(message.to)!
      const both = Math.abs(from - to) + 2 * dotRadius <= width
      const mirror = !both && from > to
      if (!mirror && message.key !== current?.key) continue
      const route = routes.get(message.key)!
      const lines = labelLines(svg, route)
      // The still puts distant labels at the left. Keep long replies by their sender throughout the step.
      if (mirror && route.label) {
        const x = from + to - route.label.x
        for (const line of lines) line.setAttribute('x', String(x))
      }
      if (manual || message.key !== current?.key) continue
      const { start, end } = messageSpan(from, both ? to : from, lines, width, half)
      if (left <= start && end <= left + width) continue
      map.scrollTo({ left: (start + end - width) / 2, behavior: 'instant' })
      left = map.scrollLeft
    }
  }
}

/** How the player draws and checks a sequence. */
export const sequence: Playable = {
  draw: conversation,
  follow,
  scene: sequenceScene,
  motion,
  message(scene, { key, to, from }, before) {
    const label = oneLine(scene.edges.find((edge) => edge.id === key)!.label)
    const waiting = [to, from].find((id) => before[id].state === 'waiting')
    return { label, waiting }
  },
  focus(scene, frame, svg, full) {
    if (full) return 'Focus on step'
    const geometry = scene.layouts.compact
    const row = geometry.sequence!.rows.find((row) => row.step === frame.step)!
    crop(svg, geometry.height, row.top, row.bottom)
    svg.before(names(scene, frame.facts))
    const count = scene.edges.length
    return 'Show all ' + count + (count === 1 ? ' message' : ' messages')
  },
}
