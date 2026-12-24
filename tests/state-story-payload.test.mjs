/** A page plays a published state story as it stands, so the story is checked by playing it. */
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { decodeScene, encodeScene, validateScene } from '@steamfield/relay/payload'
import { value } from './fixtures.mjs'
import { scene, steps, storyOf } from './state-play-fixtures.mjs'

/** Every step of the fixture has the same checkpoint object, and JSON gives each its own. */
function changed(original, change) {
  const copy = JSON.parse(JSON.stringify(original))
  change(copy)
  return copy
}

function roundTrip(input) {
  assert.deepEqual(value(validateScene(structuredClone(input))), input)
  assert.deepEqual(value(decodeScene(value(encodeScene(structuredClone(input))))), input)
}

/** Refuses the scene at one exact place, whichever way it comes in. `original` has to be fine. */
function refuses(name, original, location, input) {
  test('a story refuses ' + name, () => {
    value(validateScene(original))
    for (const result of [validateScene(input), encodeScene(input), decodeScene(JSON.stringify(input))]) {
      assert.equal(result.ok, false)
      assert.deepEqual(result.diagnostics.map((d) => [d.code, d.location]), [['E_PAYLOAD', location]])
    }
  })
}

const captions = Object.fromEntries(scene.transcript.map(({ id, caption }) => [id, caption]))

const forth = (key) => key.replace('<', '')

/**
 * Retells some steps of the finished story. Times, checkpoints, focus and transcript follow the new sends, so
 * what is wrong with them is all that is wrong. A send written as `<a>b` goes back from b to a.
 */
function retold(changes, ids = steps.map(({ id }) => id)) {
  const told = steps.filter(({ id }) => ids.includes(id)).map((step) => ({ ...step, ...changes[step.id] }))
  const forward = told.map(({ id, phases }) => ({ id, phases: phases.map((keys) => keys.map(forth)) }))
  const story = storyOf(scene, forward, captions)
  for (const [i, { phases }] of told.entries())
    for (const [j, keys] of phases.entries())
      for (const [k, key] of keys.entries()) {
        if (!key.startsWith('<')) continue
        const send = story.steps[i].timed[j].transfers[k]
        Object.assign(send, { from: send.to, to: send.from, reverse: true })
      }
  return {
    ...scene,
    story,
    focus: told.map(({ id, more = [] }, i) => ({
      nodes: [...scene.focus.find((area) => area.steps[0] === id).nodes, ...more],
      routes: [...new Set(forward[i].phases.flat().map((key) => key.replace('+', '')))].sort(),
      steps: [id],
    })),
    transcript: told.map(({ id, events, words }) => ({
      id,
      caption: captions[id],
      events: events ?? scene.transcript.find((line) => line.id === id).events,
      outcome: words,
    })),
  }
}

test('the order survives publishing with its story, focus and words unchanged', () => roundTrip(scene))

test('a story can begin inside one region, and the other region starts by itself', () => {
  roundTrip(retold({
    deliver: {
      phases: [
        ['moving>door'], ['+start of Shipping 2>due'], ['due>sent'], ['Shipping>delivered'],
        ['delivered>end of diagram'],
      ],
      events: [
        'On its way → At the door', 'Start of Shipping → Invoice due', 'Invoice due → Invoice sent',
        'Shipping → Delivered · arrives', 'Delivered → End',
      ],
    },
  }, ['deliver']))
})

refuses('a reply against the arrow of a link', scene, '$.story.steps[3].timed[1].transfers', retold({
  deliver: {
    phases: [
      ['moving>door', 'due>sent'], ['<moving>door'], ['Shipping>delivered'], ['delivered>end of diagram'],
    ],
    events: [
      'On its way → At the door', 'Invoice due → Invoice sent', 'At the door → On its way',
      'Shipping → Delivered · arrives', 'Delivered → End',
    ],
  },
}))

refuses('a send from a state that nothing is in', scene, '$.story.steps[3].timed[2].transfers', retold({
  deliver: {
    more: ['refunded'],
    phases: [['moving>door', 'due>sent'], ['Shipping>delivered'], ['refunded>end of diagram']],
    events: [
      'On its way → At the door', 'Invoice due → Invoice sent', 'Shipping → Delivered · arrives',
      'Refunded → End',
    ],
    words: 'Now: Delivered',
  },
}))

refuses('two sends from one choice in the same phase', scene, '$.story.steps[1].timed[1].transfers', retold({
  prepare: {
    more: ['refunded'],
    phases: [
      ['placed>check'], ['check>split', 'check>refunded'], ['+split>charging', '+split>packing'],
      ['packing>meet'],
    ],
    events: [
      'Placed → one or the other', 'Placed → all of them start · in stock', 'Placed → Refunded · sold out',
      'Placed → Charging', 'Placed → Packing', 'Packing → waits for all of them',
    ],
    words: 'Now: Charging and Refunded',
  },
  ship: { words: 'Now: On its way, Invoice due and Refunded' },
  deliver: { words: 'Now: Refunded' },
}))

refuses('a join left when one of two has arrived', scene, '$.story.steps[2].timed[0].transfers', retold({
  ship: {
    phases: [['meet>Shipping'], ['+start of Shipping 1>moving', '+start of Shipping 2>due']],
    events: ['Packing → Shipping', 'Start of Shipping → On its way', 'Start of Shipping → Invoice due'],
    words: 'Now: Charging, On its way and Invoice due',
  },
  deliver: { words: 'Now: Charging' },
}))

refuses('a composite state entered without the send into its second region', scene,
  '$.story.steps[2].timed[2].transfers', retold({
    ship: {
      phases: [['charging>meet'], ['meet>Shipping'], ['+start of Shipping 1>moving']],
      events: [
        'Charging → waits for all of them', 'Charging and Packing → Shipping',
        'Start of Shipping → On its way',
      ],
      words: 'Now: On its way',
    },
    deliver: {
      phases: [['moving>door'], ['Shipping>delivered'], ['delivered>end of diagram']],
      events: ['On its way → At the door', 'Shipping → Delivered · arrives', 'Delivered → End'],
    },
  }))

refuses('a composite state whose starts wait for the next step', scene, '$.story.steps[2].timed', retold({
  ship: {
    phases: [['charging>meet'], ['meet>Shipping']],
    events: ['Charging → waits for all of them', 'Charging and Packing → Shipping'],
    words: 'Now: Shipping',
  },
  deliver: {
    phases: [
      ['+start of Shipping 1>moving', '+start of Shipping 2>due'], ['moving>door', 'due>sent'],
      ['Shipping>delivered'], ['delivered>end of diagram'],
    ],
    events: [
      'Start of Shipping → On its way', 'Start of Shipping → Invoice due', 'On its way → At the door',
      'Invoice due → Invoice sent', 'Shipping → Delivered · arrives', 'Delivered → End',
    ],
  },
}))

for (const [name, location, change] of [
  ['a state that is written as done', '$.story.steps[1].timed[0].writes', ({ story, transcript }) => {
    story.steps[1].timed[0].writes = [['placed', 'state', 'done', '']]
    for (const { checkpoint } of story.steps.slice(2)) checkpoint.placed.state = 'done'
    transcript[1].events.splice(1, 0, 'Placed — done')
  }],
  ['a checkpoint where a state is running', '$.story.steps[2].checkpoint', ({ story }) => {
    story.steps[2].checkpoint.charging = { state: 'running', detail: '', owner: null }
  }],
  ['words that name another state', '$.transcript[1]', ({ transcript }) => {
    transcript[1].outcome = 'Now: Packing'
  }],
  ['an event that names another state', '$.transcript[2]', ({ transcript }) => {
    transcript[2].events[2] = 'Start of Shipping → At the door'
  }],
  ['a focus without everything in the composite state it leaves', '$.focus.routes', ({ focus }) => {
    focus[3].nodes = focus[3].nodes.filter((id) => id !== 'start of Shipping 2')
  }],
])
  refuses(name, scene, location, changed(scene, change))

const still = { story: null, focus: [], transcript: [] }

/** Any diagram as a published scene. Its parts stand in a row, joined by straight links at their feet. */
function published(nodes, edges, groups, steps) {
  const boxes = nodes.map(({ id, mark, label }, i) => ({
    ...scene.layouts.wide.boxes[0], id, x: 100 * i, y: 40, w: 50, h: 50, lines: mark ? [] : [label],
  }))
  const layout = {
    width: 100 * nodes.length,
    height: 200,
    solves: 0,
    boxes,
    groups: groups.map(({ id, nodes: [member] }) => {
      const { x } = boxes.find((box) => box.id === member)
      return { id, x, y: 10, w: 60, h: 90, headingX: x, headingY: 25, headingWidth: 40 }
    }),
    routes: edges.map(({ id, from, to }) => {
      const [a, b] = [from, to].map((end) => boxes.find((box) => box.id === end).x + 25)
      const points = [{ x: a, y: 90 }, { x: b, y: 90 }]
      return { key: id, points, label: null, distances: [0, Math.abs(a - b)] }
    }),
  }
  const view = {
    ...scene, nodes, edges, groups, layouts: { wide: layout, compact: layout }, ...still,
  }
  if (!steps) return view
  return {
    ...view,
    story: storyOf(view, steps),
    focus: steps.map(({ id, phases }) => {
      const keys = phases.flat()
      const taken = edges.filter((edge) => keys.includes(edge.id))
      const used = new Set(taken.flatMap(({ from, to }) => [from, to]))
      const shown = nodes.map((node) => node.id).filter((node) => used.has(node))
      return { nodes: shown, routes: keys.toSorted(), steps: [id] }
    }),
    transcript: steps.map(({ id, events, outcome }) => ({ id, caption: id, events, outcome })),
  }
}
const [placed] = scene.nodes
const state = (id, group = null) => ({ ...placed, id, label: id, group })
const mark = (id, kind, label, shape) => ({ ...placed, id, label, shape, mark: kind })
const fork = (id) => mark(id, 'fork', 'Split', 'square')
const choice = (id) => mark(id, 'choice', 'Choice', 'diamond')
const link = (from, to) => ({ ...scene.edges[0], id: from + '>' + to, from, to })
const count = (n, prefix) => Array.from({ length: n }, (_, i) => prefix + (i + 1))

/** Four moves, the last one to the first of several splits in a row. Each split adds a phase. */
function row(splits) {
  const ids = ['A', 'B', 'C', 'D', ...count(splits, 'split '), 'E']
  const edges = ids.slice(1).map((id, i) => link(ids[i], id))
  return {
    nodes: ids.map((id) => (id.startsWith('split') ? fork(id) : state(id))),
    edges,
    step: {
      id: 'row',
      phases: edges.map(({ id }) => [id]),
      events: ['A → B', 'B → C', 'C → D', ...Array(splits).fill('D → all of them start'), 'D → E'],
      outcome: 'Now: E',
    },
  }
}

/** One split that starts several states at once. */
function fan(branches) {
  const ids = count(branches, 'T')
  const edges = [link('E', 'fan'), ...ids.map((id) => link('fan', id))]
  return {
    nodes: [fork('fan'), ...ids.map((id) => state(id))],
    edges,
    step: {
      id: 'fan',
      phases: [['E>fan'], edges.slice(1).map(({ id }) => id)],
      events: ['E → all of them start', ...ids.map((id) => 'E → ' + id)],
      outcome: 'Now: ' + ids.slice(0, -1).join(', ') + ' and ' + ids.at(-1),
    },
  }
}

const rowOf = (splits) => {
  const { nodes, edges, step } = row(splits)
  return published(nodes, edges, [], [step])
}
const fanOf = (branches) => {
  const { nodes, edges, step } = fan(branches)
  return published([state('E'), ...nodes], edges, [], [step])
}

/** 24 states, 16 marks, 40 links and 6 composite states, and room for one more of each where a test asks. */
function full({ states = 24, marks = 16, links = 40, groups = 6 } = {}) {
  const [first, second] = [row(8), fan(12)]
  const others = count(states - 17, 'U')
  const choices = count(marks - 9, 'choice ')
  const boxes = count(groups, 'G').map((id, i) => ({ id, label: id, nodes: [others[i]], inside: null }))
  const nodes = [
    ...first.nodes, ...second.nodes, ...choices.map(choice),
    ...others.map((id) => state(id, boxes.find((group) => group.nodes[0] === id)?.id)),
  ]
  const spare = ['T1', 'T2'].flatMap((from) => [...others, ...choices].map((to) => link(from, to)))
  const edges = [...first.edges, ...second.edges]
  edges.push(...spare.slice(0, links - edges.length))
  return published(nodes, edges, boxes, [first.step, second.step])
}

test('a story of 24 states and 16 marks can have 12 phases in a step and 12 sends in a phase', () => {
  const most = full()
  const sizes = [most.nodes, most.edges, most.groups, Object.keys(most.story.steps[1].checkpoint)]
  assert.deepEqual(sizes.map((list) => list.length), [40, 40, 6, 40])
  assert.deepEqual(most.story.steps.map(({ timed }) => timed.length), [12, 2])
  assert.equal(most.story.steps[1].timed[1].transfers.length, 12)
  roundTrip(most)
})

refuses('a 13th phase in a step', rowOf(8), '$.story.steps[0].timed', rowOf(9))
refuses('a 13th send in a phase', fanOf(12), '$.story.steps[0].timed[1].transfers', fanOf(13))
for (const [name, location, size] of [
  // One mark fewer keeps the parts at 40, so only the states are too many.
  ['a 25th state', '$.nodes', { states: 25, marks: 15 }],
  ['a 17th mark', '$.nodes', { states: 23, marks: 17 }],
  ['a 41st link', '$.edges', { links: 41 }],
  ['a seventh composite state', '$.groups', { groups: 7 }],
])
  refuses(name + ', which a still can have', { ...full(size), ...still }, location, full(size))
