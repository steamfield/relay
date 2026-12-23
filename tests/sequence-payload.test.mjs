/** A published sequence has to agree with both of its drawings before a reader can use it. */
import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { test } from 'node:test'
import { decodeIndex, decodeScene, encodeIndex, encodeScene, validateScene } from 'relay-diagrams/payload'
import flow from '../evidence/015/scene.json' with { type: 'json' }
import flowIndex from '../evidence/015/index.json' with { type: 'json' }
import { value } from './fixtures.mjs'
import { scene } from './sequence-fixtures.mjs'
import { automaticScene, scene as checkout } from './sequence-play-fixtures.mjs'

function changed(original, change) {
  const copy = structuredClone(original)
  change(copy)
  return copy
}

function roundTrip(input) {
  assert.deepEqual(value(validateScene(structuredClone(input))), input)
  assert.deepEqual(value(decodeScene(value(encodeScene(structuredClone(input))))), input)
}

function refused(result) {
  assert.equal(result.ok, false)
  assert.deepEqual(result.diagnostics.map((d) => d.code), ['E_PAYLOAD'])
  assert.equal(result.diagnostics[0].cause, undefined)
}

function rejects(original, cases) {
  for (const [name, change] of cases)
    test('a scene refuses ' + name, () => {
      const input = changed(original, change)
      refused(validateScene(input))
      refused(encodeScene(input))
      refused(decodeScene(JSON.stringify(input)))
    })
}

test('the two drawings and repeated message IDs survive a version 1 round trip', () => roundTrip(scene))

test('validation detaches the sequence tree and its geometry from the caller', () => {
  const input = structuredClone(scene)
  const checked = value(validateScene(input))
  assert.notEqual(checked.sequence.items[0], input.sequence.items[0])
  assert.notEqual(checked.layouts.wide.sequence.lines[0], input.layouts.wide.sequence.lines[0])
  assert.ok(Object.isFrozen(checked.sequence.items[0]))
  assert.ok(Object.isFrozen(checked.layouts.wide.sequence.lines[0]))
})

// Keep distances correct so only the connection to the participant is in question.
function move(route, end, x) {
  route.points[end].x = x
  route.distances[1] = Math.abs(route.points[1].x - route.points[0].x)
}

const detailed = changed(scene, (s) => {
  s.accessible = { title: 'Payment', description: 'Checkout asks the bank to charge a card.' }
  s.sequence.links = [{ part: 'checkout', label: 'Help', href: 'https://example.org/help' }]
  const [pay, charge, approved, paid, declined] = s.sequence.items
  pay.number = '1'
  const note = { type: 'note', key: 'item-8', parts: ['checkout'], side: 'over', text: 'Keep a copy' }
  const branch = { key: 'item-7', text: 'receipt requested', items: [note] }
  s.sequence.items = [
    pay,
    { type: 'busy', key: 'item-1', part: 'payments', on: true },
    { type: 'create', key: 'item-2', part: 'bank' },
    charge,
    approved,
    { type: 'busy', key: 'item-3', part: 'payments', on: false },
    paid,
    { type: 'end', key: 'item-4', part: 'bank' },
    declined,
    {
      type: 'ground',
      key: 'item-5',
      items: [{ type: 'block', key: 'item-6', kind: 'opt', branches: [branch] }],
    },
  ]
  for (const layout of Object.values(s.layouts)) {
    const { boxes, routes, sequence: g, width } = layout
    const [, charge, approved, , declined] = routes
    const x = g.lines[1].x
    const y = charge.points[0].y
    layout.height = 500
    g.lines[0].bottom = g.lines[1].bottom = 500
    // Small names hang under their message, which ends where the line starts.
    boxes[2].y = g.names ? y + 9 : y - boxes[2].h / 2
    Object.assign(g.lines[2], { top: g.names ? y : y + boxes[2].h / 2, bottom: declined.points[0].y })
    g.lines[2].ended = { x: 180, y: g.lines[2].bottom + 4, lines: ['Card provider ends'] }
    g.bars = [{ id: 'item-1', x: x - 4, y: y - 12, w: 8, h: 70 }]
    move(charge, 0, x + 4)
    move(charge, 1, g.names ? g.lines[2].x : boxes[2].x)
    move(approved, 1, x + 4)
    g.grounds = [{ id: 'item-5', x: 0, y: 340, w: width, h: 144 }]
    g.frames = [{
      id: 'item-7', x: 6, y: 354, w: width - 12, h: 110, level: 0,
      heading: { x: 20, y: 375, lines: ['receipt requested'] },
    }]
    g.notes = [{ id: 'item-8', x: 30, y: 400, w: 160, h: 34, lines: ['Keep a copy'] }]
  }
})

const block = (s) => s.sequence.items.at(-1).items[0]
const note = (s) => block(s).branches[0].items[0]

test('creation, bars, endings, links and a note in a block round trip', () => roundTrip(detailed))

rejects(scene, [
  ['a sequence without its items', (s) => delete s.sequence],
  ['a sequence without phone geometry', (s) => delete s.layouts.compact.sequence],
  ['a message to a missing participant', (s) => (s.edges[0].to = 'missing')],
  ['a message naming no edge', (s) => (s.sequence.items[1].key = 'missing')],
  ['an edge with no message', (s) => s.sequence.items.pop()],
  ['an edge named twice', (s) => s.sequence.items.push({ ...s.sequence.items[0] })],
  ['messages out of edge order', (s) => s.sequence.items.reverse()],
  ['an unknown item field', (s) => (s.sequence.items[0].html = 'extra')],
  ['an unknown item type', (s) => s.sequence.items.push({ type: 'wait', key: 'item-1' })],
  ['a missing lifeline', (s) => s.layouts.wide.sequence.lines.pop()],
  ['a duplicate lifeline', (s) => s.layouts.compact.sequence.lines.push(s.layouts.compact.sequence.lines[0])],
  ['a lifeline below the drawing', (s) => s.layouts.wide.sequence.lines[0].bottom++],
  ['a nonfinite coordinate', (s) => (s.layouts.compact.sequence.lines[0].top = NaN)],
  ['an unknown geometry field', (s) => (s.layouts.wide.sequence.lines[0].label = 'extra')],
  ['a route starting off its lifeline', (s) => move(s.layouts.wide.routes[0], 0, 118)],
  ['a route ending off its phone lifeline', (s) => move(s.layouts.compact.routes[0], 1, 156)],
  ['a route on the wrong lifelines', (s) => s.layouts.wide.routes[0].points.reverse()],
  ['changed message text', (s) => (s.layouts.compact.routes[0].label.lines = ['Pay for', 'two orders'])],
  ['81 characters in a message', (s) => (s.edges[0].label = 'a'.repeat(81))],
])

rejects(detailed, [
  ['a repeated key across levels', (s) => (block(s).key = 'item-1')],
  ['a branch sharing a key with its block', (s) => (block(s).key = 'item-7')],
  ['an unknown participant in a nested note', (s) => (note(s).parts[0] = 'missing')],
  ['an unknown busy participant', (s) => (s.sequence.items[1].part = 'missing')],
  ['creation of an unknown participant', (s) => (s.sequence.items[2].part = 'missing')],
  ['the end of an unknown participant', (s) => (s.sequence.items[7].part = 'missing')],
  ['a link on an unknown participant', (s) => (s.sequence.links[0].part = 'missing')],
  ['a route starting beside the bar', (s) => move(s.layouts.wide.routes[1], 0, 370)],
  ['a route ending inside the bar', (s) => move(s.layouts.compact.routes[2], 1, 165)],
  ['a route aligned with a bar but below it', (s) => move(s.layouts.wide.routes[4], 1, 364)],
  ['a route missing the created part', (s) => move(s.layouts.wide.routes[1], 1, 518)],
  ['a missing frame', (s) => s.layouts.wide.sequence.frames.pop()],
  ['a frame for another branch', (s) => (s.layouts.compact.sequence.frames[0].id = 'other')],
  ['a frame past the right edge', (s) => (s.layouts.wide.sequence.frames[0].w = 715)],
  ['a missing note', (s) => s.layouts.compact.sequence.notes.pop()],
  ['a note for another item', (s) => (s.layouts.wide.sequence.notes[0].id = 'other')],
  ['a note below the drawing', (s) => (s.layouts.wide.sequence.notes[0].y = 470)],
  ['changed note text', (s) => (s.layouts.compact.sequence.notes[0].lines = ['Discard'])],
  ['changed branch text', (s) => (s.layouts.wide.sequence.frames[0].heading.lines = ['no receipt'])],
  ['a ground past the edge', (s) => s.layouts.compact.sequence.grounds[0].w++],
  ['a bar below the drawing', (s) => (s.layouts.wide.sequence.bars[0].h = 400)],
])

function noteLength(s, length) {
  note(s).text = 'a'.repeat(length)
  for (const { sequence } of Object.values(s.layouts)) sequence.notes[0].lines = [note(s).text]
}

test('a note can carry 200 characters', () => roundTrip(changed(detailed, (s) => noteLength(s, 200))))
rejects(detailed, [['201 characters even when the note matches', (s) => noteLength(s, 201)]])

function nested(s, grounds, blocks = 0, branches = 1) {
  let items = s.sequence.items
  for (let level = blocks - 1; level >= 0; level--) {
    const paths = Array.from({ length: branches }, (_, i) => ({
      key: 'branch-' + level + '-' + i, text: 'Choice', items: i ? [] : items,
    }))
    items = [{ type: 'block', kind: 'alt', key: 'block-' + level, branches: paths }]
    for (const layout of Object.values(s.layouts)) {
      layout.height += (branches - 1) * 64
      const frames = paths.map(({ key }, i) => {
        const y = i ? 266 + i * 64 : 64
        const heading = { x: 14, y: y + 21, lines: ['Choice'] }
        return { id: key, level, x: 0, y, w: layout.width, h: i ? 48 : 252, heading }
      })
      layout.sequence.frames = frames.concat(layout.sequence.frames)
    }
  }
  for (let i = 0; i < grounds; i++) {
    const key = 'ground-' + i
    items = [{ type: 'ground', key, items }]
    for (const { sequence, width } of Object.values(s.layouts))
      sequence.grounds = [{ id: key, x: 0, y: 62, w: width, h: 254 }, ...sequence.grounds]
  }
  s.sequence.items = items
}

test('four blocks and four grounds can enclose messages', () => {
  roundTrip(changed(scene, (s) => nested(s, 4, 4)))
})
test('a block can have 60 branches', () => roundTrip(changed(scene, (s) => nested(s, 0, 1, 60))))
rejects(scene, [
  ['a fifth nested block', (s) => nested(s, 0, 5)],
  ['a ninth nesting level including grounds', (s) => nested(s, 9)],
  ['61 branches', (s) => nested(s, 0, 1, 61)],
  ['a block without branches', (s) => s.sequence.items.push({
    type: 'block', kind: 'alt', key: 'item-1', branches: [],
  })],
])

test('a thousand levels are refused before the reader reaches the innermost item', () => {
  const input = structuredClone(scene)
  const deepest = input.sequence.items
  for (let i = 0; i < 1000; i++)
    input.sequence.items = [{ type: 'ground', key: 'item-' + i, items: input.sequence.items }]
  refused(decodeScene(JSON.stringify(input)))
  let visited = false
  deepest[0] = new Proxy(deepest[0], {
    ownKeys(target) {
      visited = true
      return Reflect.ownKeys(target)
    },
  })
  refused(validateScene(input))
  refused(encodeScene(input))
  assert.equal(visited, false)
})

test('a cyclic ground is refused without a stack overflow', () => {
  const input = changed(scene, (s) => nested(s, 1))
  input.sequence.items[0].items = input.sequence.items
  refused(validateScene(input))
  refused(encodeScene(input))
})

test('a getter on a message is refused without reading it', () => {
  const input = structuredClone(scene)
  let reads = 0
  Object.defineProperty(input.sequence.items[0], 'key', {
    get() {
      reads++
      return 'checkout>payments'
    },
  })
  refused(validateScene(input))
  refused(encodeScene(input))
  assert.equal(reads, 0)
})

function addParticipant(s) {
  const id = 'p' + (s.nodes.length + 1)
  s.nodes.push({ ...s.nodes[0], id, label: id, group: null })
  for (const layout of Object.values(s.layouts)) {
    const { width, boxes, sequence } = layout
    const box = { ...boxes[0], id, x: width + 8, lines: [id] }
    boxes.push(box)
    sequence.lines.push({ ...sequence.lines[0], part: id, x: box.x + box.w / 2 })
    layout.width += box.w + 16
  }
}

function groupPart(s, i) {
  const id = 'box-' + (i + 1)
  s.nodes[i].group = id
  s.groups.push({ id, label: '', inside: null, nodes: [s.nodes[i].id] })
  for (const layout of Object.values(s.layouts)) {
    const { x, y, w, h } = layout.boxes[i]
    layout.groups.push({ id, x, y, w, h, headingX: x, headingY: y, headingWidth: 0 })
  }
}

function addLink(s) {
  const edge = s.edges[0]
  const count = s.edges.filter((e) => e.from === edge.from && e.to === edge.to).length
  const id = edge.from + '>' + edge.to + '#' + (count + 1)
  s.edges.push({ ...edge, id })
  s.sequence?.items.push({ type: 'message', key: id })
  for (const layout of Object.values(s.layouts)) {
    const { points, label, distances } = layout.routes[0]
    const y = layout.height + 24
    if (s.sequence) {
      layout.height += 50
      for (const line of layout.sequence.lines) line.bottom = layout.height
    }
    const ends = s.sequence ? points.map(({ x }) => ({ x, y })) : points
    layout.routes.push({ key: id, points: ends, label: label && { ...label, y: y - 10 }, distances })
  }
}

const participants = changed(scene, (s) => {
  while (s.nodes.length < 12) addParticipant(s)
  s.layouts.compact.sequence.names = 'scroll'
})
const full = changed(participants, (s) => {
  for (let i = 0; i < 12; i++) groupPart(s, i)
  while (s.edges.length < 60) addLink(s)
  s.edges[0].label = 'a'.repeat(80)
})

test('12 participants, 12 unnamed boxes, 60 messages and 80 characters round trip', () => roundTrip(full))
rejects(participants, [['a 13th participant', addParticipant]])
rejects(full, [['a 61st message', addLink]])

function indexOf({ nodes, groups, edges }) {
  const entry = {
    figureId: 'shop-v0', path: 'diagram', title: 'Checkout', type: 'sequence',
    nodes: nodes.map(({ id, inside, outside }) => ({ id, inside, outside })),
    groups: groups.map(({ id, nodes, inside }) => ({ id, nodes, inside })),
    edges: edges.map(({ id, from, to }) => ({ id, from, to })),
  }
  return { version: 1, scope: 'shop', views: [entry] }
}

const fullIndex = indexOf(full)
test('the index retains the sequence type and all targets at its limits', () => {
  assert.deepEqual(value(decodeIndex(value(encodeIndex(fullIndex)))), fullIndex)
})

const chart = changed(fullIndex, ({ views: [v] }) => {
  delete v.type
  v.groups.length = 6
  v.edges.length = 40
  for (let i = 13; i <= 24; i++) v.nodes.push({ id: 'p' + i, inside: null, outside: false })
})
test('a flowchart index still carries 24 parts, six groups and 40 links', () => {
  assert.deepEqual(value(decodeIndex(value(encodeIndex(chart)))), chart)
})

for (const [name, input] of [
  ['13 participants', indexOf(changed(participants, addParticipant))],
  ['61 messages', indexOf(changed(full, addLink))],
  ['the explicit flowchart type', changed(flowIndex, (i) => (i.views[0].type = 'flowchart'))],
  ['an unknown type', changed(flowIndex, (i) => (i.views[0].type = 'unknown'))],
]) {
  test('the index refuses ' + name, () => {
    refused(encodeIndex(input))
    refused(decodeIndex(JSON.stringify(input)))
  })
}

const forty = changed(flow, (s) => {
  while (s.edges.length < 40) addLink(s)
})
test('a flowchart with a story still accepts 40 links', () => {
  assert.equal(value(decodeScene(value(encodeScene(forty)))).edges.length, 40)
})
rejects(forty, [['a 41st link in a flowchart with a story', addLink]])

rejects(flow, [
  ['the explicit flowchart type', (s) => (s.type = 'flowchart')],
  ['an unknown diagram type', (s) => (s.type = 'unknown')],
  ['sequence items on a flowchart', (s) => (s.sequence = { items: [] })],
  ['accessible on a flowchart', (s) => (s.accessible = { title: 'Worker' })],
  ['sequence geometry on a flowchart', (s) => {
    s.layouts.wide.sequence = structuredClone(scene.layouts.wide.sequence)
  }],
  ['an unnamed flowchart group', (s) => groupPart(s, 0)],
])

const branches = (s) => s.sequence.items[3].branches
const answer = (s) => s.story.steps[1].timed
const declined = 'Card provider → Payments · Declined · Delivered'

function caption(s, length) {
  s.story.steps[0].caption = s.transcript[0].caption = 'a'.repeat(length)
}

test('a written caption can have 140 characters', () => roundTrip(changed(checkout, (s) => caption(s, 140))))
test('an automatic caption can have 1600 characters', () => {
  roundTrip(changed(automaticScene(1), (s) => caption(s, 1600)))
})
rejects(automaticScene(1), [['1601 characters in a made caption', (s) => caption(s, 1601)]])
rejects(flow, [
  ['a whole still flag in a flowchart', (s) => (s.story.whole = true)],
  ['automatic steps in a flowchart', (s) => (s.story.automatic = true)],
])
rejects(detailed, [['a taken mark without a story', (s) => (block(s).branches[0].taken = true)]])

// Leave the messages outside the block so no transfer can give away the wrong branch count.
for (const [kind, problem, taken] of [
  ['alt', 'two chosen branches', [true, true]],
  ['alt', 'no chosen branch', [false, false]],
  ['par', 'a skipped branch', [true, false]],
  ['critical', 'two chosen options', [true, true, true]],
  ['critical', 'a skipped body', [false, true]],
  ['loop', 'a skipped body', [false]],
  ['opt', 'a skipped body', [false]],
]) {
  rejects(automaticScene(5), [[kind + ' with ' + problem, (s) => {
    nested(s, 0, 1, taken.length)
    const [group] = s.sequence.items
    group.kind = kind
    group.branches.forEach((branch, i) => (branch.taken = taken[i]))
    s.sequence.items.unshift(...group.branches[0].items.splice(0))
  }]])
}

rejects(checkout, [
  ['a written caption of 141 characters even when the transcript agrees', (s) => caption(s, 141)],
  ['a missing taken mark on a skipped branch', (s) => delete branches(s)[1].taken],
  ['a transfer in a skipped branch even with matching focus and transcript', (s) => {
    const transfer = { ...answer(s)[0].transfers[0], key: 'bank>payments#2' }
    answer(s).push({ depart: 4600, arrive: 5300, transfers: [transfer], writes: [] })
    s.story.steps[1].settleAt = 5300
    s.focus[1].routes.splice(1, 0, transfer.key)
    s.transcript[1].events.push(declined)
  }],
  ['a whole still whose poster is another step', (s) => (s.story.poster = s.story.steps[1].settleAt)],
  ['a written step with the ID of an automatic one', (s) => {
    s.story.steps[0].id = s.focus[0].steps[0] = s.transcript[0].id = 'message-1'
    s.layouts.compact.sequence.rows[0].step = 'message-1'
  }],
  ['a skipped message in the transcript', (s) => (s.transcript[1].events[0] = declined)],
  ['a phase naming a missing state', (s) => (answer(s)[1].states = ['missing'])],
  ['a phase naming a state in a skipped branch', (s) => {
    const [yes, no] = branches(s)
    no.items.push(yes.items.pop())
  }],
  ['a state label that disagrees with its write', (s) => {
    answer(s)[1].writes[0][2] = 'failed'
    s.transcript[1].events[2] = s.transcript[1].outcome = 'Payments — failed'
  }],
  ['a played state item that no phase lists', (s) => {
    delete answer(s)[1].states
    answer(s)[1].writes = []
    s.transcript[1].events.pop()
    s.transcript[1].outcome = 'Payments — waiting, For the bank’s answer'
  }],
  ['a writes-only phase after a transfer', (s) => {
    const last = answer(s)[1]
    answer(s).push({ depart: 4600, arrive: 4600, transfers: [], writes: last.writes, states: last.states })
    delete last.states
    last.writes = []
  }],
])

test('a step can start with an immediate state change before its messages', () => {
  roundTrip(changed(checkout, (s) => {
    const last = answer(s)[1]
    answer(s).unshift({ depart: 3200, arrive: 3200, transfers: [], writes: last.writes, states: last.states })
    delete last.states
    last.writes = []
    const { items } = branches(s)[0]
    items.unshift(items.pop())
    const { events } = s.transcript[1]
    events.unshift(events.pop())
  }))
})

// Recorded from the phase 1 scaffold, before sequence validation.
const hash = (wire) => createHash('sha256').update(value(wire)).digest('hex')
test('a flowchart scene keeps its published bytes', () => {
  assert.equal(hash(encodeScene(flow)), '6a4e6b6415769283005e90dd15bcacbeac11907496852e84e7b5f3abc62a3f70')
})
test('a flowchart index keeps its published bytes', () => {
  const expected = '779f078aae966ce595e0816109b6a894f56151835d35fb0f7344fc52ad744bea'
  assert.equal(hash(encodeIndex(flowIndex)), expected)
})

rejects(automaticScene(2), [['an automatic step that lasts longer than the others', (s) => {
  s.story.steps[1].end += 200
  s.story.total += 200
}]])

test('a step can have eight messages in a row and no more', () => {
  const inOneStep = (count) => changed(automaticScene(count), (s) => {
    const [first, ...rest] = s.story.steps
    const last = rest.at(-1)
    delete s.story.automatic
    first.id = 'all'
    first.timed.push(...rest.flatMap((step) => step.timed))
    first.timed.forEach((phase, i) => Object.assign(phase, { depart: i * 700, arrive: (i + 1) * 700 }))
    Object.assign(first, { settleAt: count * 700, end: count * 700 + 1500, checkpoint: last.checkpoint })
    s.story.poster = first.settleAt
    s.story.total = first.end
    s.story.steps = [first]
    s.focus = [{ ...s.focus[0], routes: s.edges.map(({ id }) => id), steps: ['all'] }]
    s.transcript = [{ ...s.transcript[0], id: 'all', events: s.transcript.flatMap(({ events }) => events) }]
    const { rows } = s.layouts.compact.sequence
    s.layouts.compact.sequence.rows = [{ step: 'all', top: rows[0].top, bottom: rows.at(-1).bottom }]
  })
  roundTrip(inOneStep(8))
  assert.equal(validateScene(inOneStep(9)).ok, false)
})
