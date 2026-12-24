/** Smaller ways a published sequence can disagree with itself, and values built to slow a reader down. */
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { decodeScene, encodeScene, validateScene } from '@steamfield/relay/payload'
import flow from './fixtures/scenes/scene.json' with { type: 'json' }
import { value } from './fixtures.mjs'
import { scene } from './sequence-fixtures.mjs'

function changed(change, original = scene) {
  const copy = structuredClone(original)
  change(copy)
  return copy
}

function accepts(name, input) {
  test(name, () => assert.deepEqual(value(decodeScene(value(encodeScene(input)))), input))
}

function refused(input) {
  const checked = validateScene(input)
  assert.equal(checked.ok, false)
  assert.equal(checked.diagnostics[0].code, 'E_PAYLOAD')
  assert.equal(checked.diagnostics[0].cause, undefined)
}

function refuses(name, original, change) {
  test('a scene refuses ' + name, () => {
    value(validateScene(structuredClone(original)))
    refused(changed(change, original))
  })
}

const layouts = (s) => Object.values(s.layouts)
const linked = (href) => (s) => (s.sequence.links = [{ part: 'bank', label: 'Help', href }])

for (const href of ['https://example.org/a:b', 'mailto:help@example.org', '../help.html#a:b', '/help'])
  accepts('a participant can link to ' + href, changed(linked(href)))
for (const href of ['javascript:alert(1)', ' javascript:alert(1)', 'JavaScript:alert(1)', 'data:text/html,hi'])
  refuses('a participant linking to "' + href + '"', scene, linked(href))
refuses('an empty list of links', scene, (s) => (s.sequence.links = []))

const wrapped = changed((s) => {
  s.edges[0].label = 'one two three four five six'
  for (const { routes } of layouts(s)) routes[0].label.lines = s.edges[0].label.split(' ')
})
accepts('a message can wrap to more lines than a link', wrapped)
refuses('message text that runs below the drawing', wrapped, (s) => (s.layouts.wide.routes[0].label.y = 270))
const chart = value(validateScene(flow))
const linkText = (...lines) => (s) => {
  s.edges[0].label = lines.join('\n')
  for (const { routes } of layouts(s))
    routes.find((route) => route.key === s.edges[0].id).label = { x: 10, y: 10, lines }
}
accepts('a flowchart link can have five lines', changed(linkText('a', 'b', 'c', 'd', 'e'), chart))
refuses('a flowchart link with six lines', chart, linkText('a', 'b', 'c', 'd', 'e', 'f'))

const stateful = changed((s) => {
  s.sequence.items.push({ type: 'state', key: 'item-1', part: 'bank', state: 'waiting', detail: '' })
  for (const { sequence } of layouts(s))
    sequence.states = [{ id: 'item-1', x: 200, y: 280, w: 100, h: 26, lines: ['Waiting'] }]
})
accepts('a state carries its label', stateful)
refuses('a missing state label', stateful, (s) => s.layouts.compact.sequence.states.pop())
refuses('a state label past the edge', stateful, (s) => (s.layouts.compact.sequence.states[0].x = 229))
refuses('an unknown state', stateful, (s) => (s.sequence.items.at(-1).state = 'asleep'))
refuses('a row for a step that is not there', scene, (s) => {
  s.layouts.compact.sequence.rows = [{ step: 'pay', top: 0, bottom: 100 }]
})

const busy = changed((s) => {
  s.sequence.items.unshift({ type: 'busy', key: 'item-1', part: 'payments', on: true })
  s.layouts.wide.sequence.bars = [{ id: 'item-1', x: 356, y: 100, w: 8, h: 100 }]
  s.layouts.compact.sequence.bars = [{ id: 'item-1', x: 159, y: 100, w: 8, h: 100 }]
  for (const [layout, x] of [[s.layouts.wide, 356], [s.layouts.compact, 159]]) {
    layout.routes[0].points[1].x = x
    layout.routes[0].distances[1] -= 4
  }
})
accepts('a message can end on a bar', busy)
refuses('a message ending on the bar of another participant', busy, (s) => (s.sequence.items[0].part = 'bank'))
refuses('a missing bar', busy, (s) => s.layouts.wide.sequence.bars.pop())
refuses('a bar for an item that closes one', busy, (s) => (s.sequence.items[0].on = false))

refuses('a lifeline that ends with no item to end it', scene, (s) => {
  const { x, bottom } = Object.assign(s.layouts.wide.sequence.lines[0], { bottom: 270 })
  s.layouts.wide.sequence.lines[0].ended = { x: x + 14, y: bottom + 4, lines: ['Checkout ends'] }
})
refuses('a lifeline away from its name', scene, (s) => {
  const { routes, sequence } = s.layouts.wide
  sequence.lines[2].x = 700
  for (const { points, distances } of routes)
    for (const point of points) {
      if (point.x !== 608) continue
      point.x = 700
      distances[1] += 92
    }
})
const ended = changed((s) => {
  s.sequence.items.push({ type: 'end', key: 'item-1', part: 'bank' })
  for (const { sequence, routes } of layouts(s)) {
    const bottom = routes[4].points[0].y
    const ended = { x: 180, y: bottom + 4, lines: ['Card provider', 'ends'] }
    Object.assign(sequence.lines[2], { bottom, ended })
  }
})
accepts('a lifeline can end early', ended)
refuses('an ended lifeline without its cross', ended, (s) => delete s.layouts.wide.sequence.lines[2].ended)
refuses('a lifeline that starts away from the lower edge of its name', scene, (s) => {
  s.layouts.wide.sequence.lines[0].top = 63
})
accepts('names can repeat at the very bottom', changed((s) => (s.layouts.wide.sequence.repeat = 298)))
refuses('repeated names that run below the drawing', scene, (s) => (s.layouts.wide.sequence.repeat = 299))
refuses('a note beside two participants', scene, (s) => {
  const note = { type: 'note', key: 'item-1', parts: ['bank', 'checkout'], side: 'left', text: 'Hi' }
  s.sequence.items.push(note)
  for (const { sequence } of layouts(s))
    sequence.notes = [{ id: 'item-1', x: 0, y: 200, w: 90, h: 34, lines: ['Hi'] }]
})

const blocked = changed((s) => {
  const branches = [{ key: 'item-2', text: '', items: s.sequence.items }]
  s.sequence.items = [{ type: 'block', key: 'item-1', kind: 'opt', branches }]
  for (const { sequence, width } of layouts(s))
    sequence.frames = [{ id: 'item-2', x: 0, y: 70, w: width, h: 240, level: 0, heading: { x: 14, y: 91, lines: [] } }]
})
accepts('a branch can have no text', blocked)
refuses('an outermost block drawn as a nested one', blocked, (s) => (s.layouts.wide.sequence.frames[0].level = 1))
refuses('a heading outside its frame', blocked, (s) => (s.layouts.wide.sequence.frames[0].heading.y = 20))
refuses('text in the heading of a branch without any', blocked, (s) => {
  s.layouts.wide.sequence.frames[0].heading.lines = ['paid']
})

test('a type behind a getter is refused without reading it', () => {
  const input = structuredClone(scene)
  let reads = 0
  Object.defineProperty(input, 'type', { enumerable: true, get: () => (reads++, 'sequence') })
  refused(input)
  assert.equal(reads, 0)
})

function countedReads(item, onRead) {
  return new Proxy(item, {
    ownKeys(target) {
      onRead()
      return Reflect.ownKeys(target)
    },
  })
}

test('a hundred levels are refused before the innermost item is read', () => {
  const input = structuredClone(scene)
  let reads = 0
  let items = [countedReads(input.sequence.items[0], () => reads++)]
  for (let i = 0; i < 100; i++) items = [{ type: 'ground', key: 'item-' + i, items }]
  input.sequence.items = items
  refused(input)
  assert.equal(reads, 0)
})

test('a small value that repeats one list at every level is refused after a thousand items', () => {
  const input = structuredClone(scene)
  let reads = 0
  let items = []
  for (let level = 0; level < 4; level++) {
    const ground = countedReads({ type: 'ground', key: 'item-' + level, items }, () => reads++)
    items = Array(20).fill(ground)
  }
  input.sequence.items = items
  refused(input)
  // Reading one item looks at its keys four times.
  assert.ok(reads > 0 && reads <= 4 * 1000, reads + ' reads')
})

const scrolled = changed((s) => {
  const g = s.layouts.compact.sequence
  g.names = 'scroll'
  g.far = [{ key: 'payments>bank', x: 173, y: 170, lines: ['to Card', 'provider'] }]
})
const farOf = (s) => s.layouts.compact.sequence.far
accepts('a scrolling drawing can name the far end of a message', scrolled)
refuses('other words for the far end', scrolled, (s) => (farOf(s)[0].lines = ['to Checkout']))
refuses('the far end of a message named twice', scrolled, (s) => farOf(s).push(farOf(s)[0]))
refuses('a far end below the drawing', scrolled, (s) => (farOf(s)[0].y = 310))
refuses('a far end where nothing scrolls', scrolled, (s) => (s.layouts.compact.sequence.names = 'row'))

refuses('a phone drawing that doesn’t say how its names sit', scene, (s) => {
  delete s.layouts.compact.sequence.names
  s.layouts.compact.sequence.rows = []
})
