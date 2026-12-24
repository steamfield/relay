/** A state diagram with a story has room for its words from the start, so nothing moves while it plays. */
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { layout } from '@steamfield/relay/layout'
import { value } from './fixtures.mjs'
import { clear } from './geometry.mjs'
import { scene, storyOf } from './state-play-fixtures.mjs'

const part = (id, label = id) => ({
  id, label, subtitle: '', shape: 'round', kind: 'service', group: null, inside: null,
  outside: false, status: false, owners: [], details: [], rows: [],
})
const start = { ...part('begin', 'Start'), mark: 'start', shape: 'circle' }
const split = { ...part('split', 'Split'), mark: 'fork', shape: 'square' }
const meet = { ...part('meet', 'Join'), mark: 'join', shape: 'square' }
const link = (from, to, label = '') => ({
  id: from + '>' + to, from, to, label, style: 'solid', weight: 'normal', heavy: false,
})
const group = (id, nodes, label = id) => ({ id, label, nodes, inside: null })
const machine = (parts, edges = [], groups = [], direction = 'LR') => ({
  type: 'state', path: 'diagram', title: '', summary: '', direction, story: null, edges, groups,
  nodes: parts.map((p) => ({ ...p, group: groups.find((g) => g.nodes.includes(p.id))?.id ?? null })),
})

/** Gives a view a story of one step for each list of links. Without any, it takes the first link. */
const playing = (view, ...steps) => ({
  ...view,
  story: storyOf(view, (steps.length ? steps : [[view.edges[0].id]]).map((keys, i) => ({
    id: 'step ' + i, phases: keys.map((key) => [key]),
  }))),
})

async function draw(view, width) {
  const g = value(await layout(view, width))
  clear(view, g)
  return g
}

const right = (b) => b.x + b.w
const bottom = (b) => b.y + b.h
const overlaps = (a, b) => a.x < right(b) && b.x < right(a) && a.y < bottom(b) && b.y < bottom(a)
const holds = (a, b) => b.x >= a.x && b.y >= a.y && right(b) <= right(a) && bottom(b) <= bottom(a)
const box = (g, id) => g.boxes.find((b) => b.id === id)

/** The widths of link texts at 12 px in Relay's font envelope. */
const widths = { 'both are done': 97, 'in stock': 55, 'sold out': 56, arrives: 49 }

/** Every part, stretch of a link and link text that some words would cover. */
function covered(view, g, words) {
  const stretches = g.routes.flatMap(({ key, points }) => points.slice(1).map((b, i) => {
    const a = points[i]
    // A line has no area, so it gets a pixel around it.
    const [x, y] = [Math.min(a.x, b.x) - 1, Math.min(a.y, b.y) - 1]
    return { id: key, x, y, w: Math.abs(a.x - b.x) + 2, h: Math.abs(a.y - b.y) + 2 }
  }))
  const texts = g.routes.flatMap(({ key, label }, i) => {
    if (!label) return []
    const w = widths[view.edges[i].label]
    assert.ok(w && !label.lines, 'no measurement for the text on ' + key)
    return [{ id: 'text on ' + key, x: label.x - w / 2, y: label.y - 12, w, h: 16 }]
  })
  return [...g.boxes, ...stretches, ...texts].filter((other) => overlaps(words, other)).map(({ id }) => id)
}

/** Where a join says how many are here: 8 px under a standing bar, or right of a lying one. */
function wordsAt({ x, y, w, h }, width = 78) {
  const corner = h > w ? { x: x + w / 2 - 39, y: y + h + 8 } : { x: x + w + 8, y: y + h / 2 - 8 }
  return { ...corner, w: width, h: 16 }
}

function hasRoom(view, g, width) {
  const words = wordsAt(box(g, 'meet'), width)
  assert.deepEqual(covered(view, g, words), [])
  for (const { id, headingX: x, headingY, headingWidth: w } of g.groups)
    assert.ok(!overlaps(words, { x, y: headingY - 14, w, h: 19 }), 'on the heading of ' + id)
  assert.ok(holds({ x: 0, y: 0, w: g.width, h: g.height }, words), 'the words leave the drawing')
  return words
}

for (const [name, still, story] of [['Paid', 84, 130], ['Charging', 110, 170], ['On its way', 122, 182]])
  test('a story keeps 60 px beside the name ' + name, async () => {
    // The least width of a state is 84, so the 38 px of Paid and its two insets leave 14 over.
    const view = machine([part(name), part('Done')], [link(name, 'Done')])
    assert.equal(box(await draw(view, 1088), name).w, still)
    assert.equal(box(await draw(playing(view), 1088), name).w, story)
  })

test('a name that fills the widest state wraps before the room for Now', async () => {
  const name = 'Waiting for the courier to collect it'
  const view = machine([part('long', name), part('Done')], [link('long', 'Done')])
  const still = box(await draw(view, 1088), 'long')
  assert.deepEqual([still.w, still.lines], [240, ['Waiting for the courier', 'to collect it']])
  const story = box(await draw(playing(view), 1088), 'long')
  assert.deepEqual([story.w, story.lines], [240, ['Waiting for the', 'courier to collect', 'it']])
})

test('a phone keeps the words of a name whole beside Now', async () => {
  const view = machine([part('Charging'), part('Refunded')], [link('Charging', 'Refunded')])
  const g = await draw(playing(view), 328)
  assert.deepEqual(g.boxes.map(({ lines }) => lines), [['Charging'], ['Refunded']])
  // The names take 78 and 83 px, with 16 on both sides.
  assert.ok(box(g, 'Charging').w >= 170 && box(g, 'Refunded').w >= 175)
  assert.equal(g.width, 328)
})

// 182 px of heading at 14 px, so the state inside doesn't decide how wide the outline is.
const courier = 'Waiting for the courier'
const nameWidth = 182
const waiting = (direction, to, ...parts) => machine([part('Order'), ...parts, part('Paid')], [
  link('Order', to), ...parts.map(({ id }) => link(id, 'Paid')),
], [group('Hold', [...parts.map(({ id }) => id), 'Paid'], courier)], direction)

for (const [direction, width, to, how] of [
  ['LR', 1088, 'Hold', 'on its outline'],
  ['TB', 1088, 'Paid', 'through its top'],
  ['LR', 328, 'Hold', 'on its outline'],
  ['LR', 328, 'Paid', 'through its top'],
])
  test(`a heading without a start under it has room for Now, entered ${how}, ${direction} at ${width}`,
    async () => {
      const view = waiting(direction, to)
      const g = await draw(playing(view), width)
      const [{ headingX, headingY, ...outline }] = g.groups
      const heading = { x: headingX, y: headingY - 14, w: nameWidth + 60, h: 19 }
      assert.ok(holds(outline, heading), 'Now leaves the outline')
      assert.deepEqual(covered(view, g, heading), [])
    })

for (const [width, outline] of [[1088, 247], [328, 204]])
  test('a composite state with a start is as wide in a story as in a still at ' + width, async () => {
    const view = waiting('LR', 'Hold', start)
    assert.equal((await draw(view, width)).groups[0].w, outline)
    assert.equal((await draw(playing(view), width)).groups[0].w, outline)
  })

/** Two things at once. Either can stop, and those links pass close to the join. */
const order = (direction = 'LR') => machine(
  [part('Order'), split, part('Pay'), part('Pack'), meet, part('Ship'), part('Stop')],
  [
    link('Order', 'split'), link('split', 'Pay'), link('split', 'Pack'),
    link('Pay', 'meet'), link('Pack', 'meet'), link('meet', 'Ship', 'both are done'),
    link('Pay', 'Stop'), link('Pack', 'Stop'),
  ],
  [group('Way', ['Ship'])], direction,
)

for (const [direction, width, how] of [
  ['LR', 1088, 'standing'], ['RL', 1088, 'standing'], ['TB', 1088, 'lying'], ['BT', 1088, 'lying'],
  ['LR', 328, 'lying'],
])
  test(`a ${how} join has room for “2 of 2 here”, ${direction} at ${width}`, async () => {
    const view = order(direction)
    const g = await draw(playing(view), width)
    const bar = box(g, 'meet')
    assert.equal(how === 'standing' ? bar.w : bar.h, 6)
    hasRoom(view, g)
  })

for (const width of [1088, 328])
  test('the words of a join stay inside its composite state at ' + width, async () => {
    const view = machine([part('Pay'), part('Pack'), meet], [link('Pay', 'meet'), link('Pack', 'meet')],
      [group('Prepare', ['Pay', 'Pack', 'meet'])])
    const g = await draw(playing(view), width)
    assert.ok(holds(g.groups[0], hasRoom(view, g)))
  })

const jobs = Array.from({ length: 12 }, (_, i) => 'Job ' + (i + 1))
for (const width of [1088, 328])
  test('a join with 12 links has room for “12 of 12 here” at ' + width, async () => {
    const view = machine([split, ...jobs.map((id) => part(id)), meet, part('Ship')], [
      ...jobs.map((id) => link('split', id)), ...jobs.map((id) => link(id, 'meet')), link('meet', 'Ship'),
    ])
    // Two more digits than “2 of 2 here” has, and each takes up to 8.5 px.
    hasRoom(view, await draw(playing(view), width), 95)
  })

test('the order with regions and notes has room for the words of its join at both widths', async () => {
  const { nodes, edges, groups, story } = scene
  const view = { ...machine([]), nodes, edges, groups, story }
  for (const width of [1088, 328]) hasRoom(view, await draw(view, width))
})

for (const width of [1088, 328])
  test('a story that never reaches the join is drawn like one that does at ' + width, async () => {
    const view = order()
    const all = ['Order>split', 'split>Pay', 'Pay>meet', 'Pack>meet', 'meet>Ship']
    const g = await draw(playing(view, ['Order>split']), width)
    assert.deepEqual(await draw(playing(view, ...all.map((key) => [key])), width), g)
    assert.deepEqual(await draw(playing(view, all), width), g)
  })

const at = (...numbers) => numbers.join(' ')
/** Every number of a drawing that decides where something is. */
const placesOf = ({ width, height, boxes, groups, routes }) => ({
  size: at(width, height),
  boxes: boxes.map((b) => at(b.id, b.x, b.y, b.w, b.h, b.titleY)),
  groups: groups.map((o) => at(o.x, o.y, o.w, o.h, o.headingX, o.headingY, o.headingWidth)),
  links: routes.map(({ points }) => points.map(({ x, y }) => x + ',' + y).join(' ')),
  text: routes.flatMap(({ label }) => (label ? [at(label.x, label.y)] : [])),
})
for (const [width, places] of [
  [1088, {
    size: '1088 191',
    boxes: [
      'Order 203 61 84 52 31', 'split 314 56 6 62 0', 'Pay 360 50 84 52 31', 'Pack 360 127 84 52 31',
      'meet 547 47 6 62 0', 'Ship 776 52 84 52 31', 'Stop 521 127 84 52 31',
    ],
    groups: ['752 12 132 116 764 33 37'],
    links: [
      '287,87 314,87', '320,76 360,76', '320,98 340,98 340,153 360,153', '444,67 547,67',
      '444,144 489,144 489,89 547,89', '553,78 776,78', '444,84 501,84 501,144 521,144', '444,162 521,162',
    ],
    text: ['664.5 68'],
  }],
  [328, {
    size: '328 555',
    boxes: [
      'Order 10 8 124 52 31', 'split 52 87 62 6 0', 'Pay 10 139 124 52 31', 'Pack 10 215 124 52 31',
      'meet 52 313 62 6 0', 'Ship 10 411 124 52 31', 'Stop 10 495 124 52 31',
    ],
    groups: ['2 377 140 94 14 398 37'],
    links: [
      '72,60 72,87', '72,93 72,139', '94,93 94,107 146,107 146,235 134,235',
      '134,171 154,171 154,299 94,299 94,313', '72,267 72,313', '72,319 72,411',
      '134,159 170,159 170,527 134,527', '134,247 162,247 162,515 134,515',
    ],
    text: ['72 352'],
  }],
])
  test('a still keeps no room for the words of a join or a heading at ' + width, async () => {
    assert.deepEqual(placesOf(await draw(order(), width)), places)
  })
