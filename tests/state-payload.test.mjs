/** A published state diagram has to agree with both of its drawings. Its index tells states from marks. */
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { decodeIndex, decodeScene, encodeIndex, encodeScene, validateScene } from 'relay-diagrams/payload'
import flow from '../evidence/015/scene.json' with { type: 'json' }
import { value } from './fixtures.mjs'
import { scene } from './state-fixtures.mjs'

function changed(original, change) {
  const copy = structuredClone(original)
  change(copy)
  return copy
}

function roundTrip(input) {
  assert.deepEqual(value(validateScene(structuredClone(input))), input)
  assert.deepEqual(value(decodeScene(value(encodeScene(structuredClone(input))))), input)
}

function indexRoundTrip(input) {
  assert.deepEqual(value(decodeIndex(value(encodeIndex(structuredClone(input))))), input)
}

/** The problem is at `place` or at something in it, so a rule can name a field or the part that holds it. */
function refused(result, place) {
  assert.equal(result.ok, false)
  assert.deepEqual(result.diagnostics.map((d) => d.code), ['E_PAYLOAD'])
  const [{ location, cause }] = result.diagnostics
  assert.equal(cause, undefined)
  const within = location === place || location.startsWith(place + '.') || location.startsWith(place + '[')
  assert.ok(within, location + ' is not in ' + place)
}

function rejects(original, cases) {
  for (const [name, place, change] of cases)
    test('a scene refuses ' + name, () => {
      value(validateScene(original))
      const input = changed(original, change)
      refused(validateScene(input), place)
      refused(encodeScene(input), place)
      refused(decodeScene(JSON.stringify(input)), place)
    })
}

function rejectsIndex(original, cases) {
  for (const [name, place, change] of cases)
    test('the index refuses ' + name, () => {
      value(encodeIndex(original))
      const input = changed(original, ({ views }) => change(...views, views))
      refused(encodeIndex(input), place)
      refused(decodeIndex(JSON.stringify(input)), place)
    })
}

const drawings = (s) => Object.values(s.layouts)

/** Moves a link and keeps its distances right, so only where it ends is in question. */
function draw(layout, key, corners) {
  const route = layout.routes.find((r) => r.key === key)
  let length = 0
  route.points = corners.map(([x, y]) => ({ x, y }))
  route.distances = corners.map(([x, y], i) => {
    const [px, py] = corners[i - 1] ?? [x, y]
    return (length += Math.hypot(x - px, y - py))
  })
}

test('an order survives publishing with its type, its marks and the names of its marks', () => {
  const wire = value(encodeScene(structuredClone(scene)))
  assert.deepEqual(value(decodeScene(wire)), scene)
  const { type, nodes } = JSON.parse(wire)
  assert.equal(type, 'state')
  assert.deepEqual(nodes.filter((n) => n.mark).map((n) => [n.id, n.mark, n.label]), [
    ['check', 'choice', 'Choice'],
    ['start of diagram', 'start', 'Start'],
    ['start of Shipping', 'start', 'Start'],
    ['end of diagram', 'end', 'End'],
  ])
})

const both = changed(scene, (s) => {
  const { wide, compact } = s.layouts
  const id = 'Shipping>refunded'
  s.edges.push({ ...s.edges[0], id, from: 'Shipping', to: 'refunded' })
  for (const { routes } of [wide, compact]) routes.push({ key: id, points: [], label: null, distances: [] })
  draw(wide, id, [[500, 168], [500, 240], [402, 240]])
  draw(compact, id, [[230, 239], [230, 205]])
})
test('links to and from a composite state end on its outline in both drawings', () => roundTrip(both))

for (const [mark, label] of [['fork', 'Split'], ['join', 'Join']])
  test('links meet the bar of a ' + mark + ' anywhere along it, standing or lying', () => {
    roundTrip(changed(scene, (s) => {
      Object.assign(s.nodes[3], { mark, label, shape: 'square' })
      const { wide, compact } = s.layouts
      Object.assign(wide.boxes[3], { x: 336, y: 88, w: 6, h: 60 })
      draw(wide, 'placed>check', [[196, 110], [336, 110]])
      draw(wide, 'check>refunded', [[342, 132], [380, 132], [380, 230]])
      Object.assign(compact.boxes[3], { x: 78, y: 164, w: 64, h: 6 })
      draw(compact, 'check>Shipping', [[100, 170], [100, 239]])
      draw(compact, 'check>refunded', [[122, 170], [122, 180], [196, 180]])
    }))
  })

rejects(scene, [
  ['an unknown mark', '$.nodes[3].mark', (s) => (s.nodes[3].mark = 'history')],
  ['a mark on a flowchart', '$.nodes[3]', (s) => delete s.type],
  ['a mark on a sequence', '$.nodes[3]', (s) => (s.type = 'sequence')],
  ['a mark with a subtitle, even one its drawings show', '$.nodes[3]', (s) => {
    s.nodes[3].subtitle = 'by card'
    for (const { boxes } of drawings(s)) boxes[3].subtitle = ['by card']
  }],
  ['a mark with a status', '$.nodes[3]', (s) => (s.nodes[3].status = true)],
  ['a mark with rows, even ones its drawings show', '$.nodes[3]', (s) => {
    s.nodes[3].rows = ['placed']
    for (const { boxes } of drawings(s)) boxes[3].rows = [{ id: 'placed', y: 5, h: 10, lines: ['Placed'] }]
  }],
  ['a mark with owners, even ones its drawings show', '$.nodes[3]', (s) => {
    s.nodes[3].owners = ['placed']
    const ownerLines = [{ id: null, lines: ['Free'] }, { id: 'placed', lines: ['Locked by Placed'] }]
    for (const { boxes } of drawings(s)) Object.assign(boxes[3], { ownerY: 5, ownerLines })
  }],
  ['a start drawn with the outline of a bar', '$.nodes[4]', (s) => (s.nodes[4].shape = 'square')],
  ['a state with a status', '$.nodes[0]', (s) => (s.nodes[0].status = true)],
  ['a state with rows', '$.nodes[0]', (s) => {
    s.nodes[0].rows = ['check']
    for (const { boxes } of drawings(s)) boxes[0].rows = [{ id: 'check', y: 5, h: 10, lines: ['Choice'] }]
  }],
  ['a mark with an address', '$.nodes[3]', (s) => (s.nodes[3].href = 'https://example.org/')],
  ['a mark that opens a diagram', '$.nodes[3]', (s) => (s.nodes[3].inside = { type: 'flowchart', count: 1 })],
  ['a mark whose name is drawn', '$.layouts.wide.boxes[3]', ({ layouts }) => {
    layouts.wide.boxes[3].lines = ['Choice']
  }],
  ['a state whose name is not drawn', '$.layouts.compact.boxes[0]', ({ layouts }) => {
    layouts.compact.boxes[0].lines = []
  }],
  ['a mark without a place on a phone', '$.layouts.compact.boxes', (s) => s.layouts.compact.boxes.pop()],
  ['a composite state without a name', '$.groups[0].label', (s) => (s.groups[0].label = '')],
  ['the items of a sequence', '$', (s) => (s.sequence = { items: [] })],
  ['the direction left to layout', '$', (s) => (s.anyDirection = true)],
  ['a link to a state that is not there', '$.edges', (s) => (s.edges[1].to = 'missing')],
  ['a link from a composite state to itself', '$.edges', (s) => (s.edges[2].from = 'Shipping')],
])

// Every one of these still touches the square around its mark, or a part inside its composite state.
rejects(scene, [
  ['a link that stops short of an end', '$.layouts.wide.routes[5]', (s) => {
    draw(s.layouts.wide, 'refunded>end of diagram', [[402, 256], [428, 256]])
  }],
  ['a link that leaves the square around a start, not its dot', '$.layouts.wide.routes[0]', (s) => {
    draw(s.layouts.wide, 'start of diagram>placed', [[35, 105], [62, 105]])
  }],
  ['a link that meets the square around a choice, not its diamond', '$.layouts.compact.routes[1]', (s) => {
    draw(s.layouts.compact, 'placed>check', [[90, 96], [90, 164]])
  }],
  ['a link to a composite state that ends on a state in it', '$.layouts.wide.routes[2]', (s) => {
    draw(s.layouts.wide, 'check>Shipping', [[342, 110], [476, 110]])
  }],
  ['a link that leaves from inside its state', '$.layouts.compact.routes[1]', (s) => {
    draw(s.layouts.compact, 'placed>check', [[100, 90], [100, 164]])
  }],
])

function subtitle(s, length) {
  s.nodes[0].subtitle = 'a'.repeat(length)
  for (const { boxes } of drawings(s)) boxes[0].subtitle = [s.nodes[0].subtitle]
}
test('a state can have a subtitle of 80 characters', () => roundTrip(changed(scene, (s) => subtitle(s, 80))))
rejects(scene, [['a subtitle of 81 characters', '$.nodes[0].subtitle', (s) => subtitle(s, 81)]])
rejects(flow, [
  ['41 characters under the name of a flowchart part', '$.nodes[0].subtitle', (s) => subtitle(s, 41)],
])

function addPart(s, extra = {}) {
  const id = 'part ' + (s.nodes.length + 1)
  s.nodes.push({ ...s.nodes[0], id, label: id, ...extra })
  for (const layout of drawings(s)) {
    const size = extra.mark ? { w: 14, h: 14, titleY: 0, lines: [] } : { lines: [id] }
    layout.boxes.push({ ...layout.boxes[0], id, x: 8, y: layout.height, ...size })
    layout.height += 60
  }
  return id
}
const addMark = (s) => addPart(s, { mark: 'end', shape: 'circle', label: 'End' })

/** Puts a frame of its own around the last part. */
function wrapLast(s) {
  const id = 'group ' + (s.groups.length + 1)
  const part = s.nodes.at(-1)
  part.group = id
  s.groups.push({ id, label: id, nodes: [part.id], inside: null })
  for (const { boxes, groups } of drawings(s)) {
    const { x, y, w, h } = boxes.at(-1)
    groups.push({ id, x, y, w, h, headingX: x, headingY: y, headingWidth: 10 })
  }
}

function addLink(s) {
  const count = s.edges.filter((e) => e.from === 'placed' && e.to === 'check').length
  const id = 'placed>check#' + (count + 1)
  s.edges.push({ ...s.edges[1], id })
  for (const { routes } of drawings(s)) routes.push({ ...routes[1], key: id })
}

const full = changed(scene, (s) => {
  while (s.groups.length < 16) {
    addPart(s)
    wrapLast(s)
  }
  while (s.nodes.length < 34) addPart(s)
  while (s.nodes.length < 50) addMark(s)
  while (s.edges.length < 60) addLink(s)
})

/** The order has three states and four marks. Each of these is one past a single limit. */
const over = [
  ['a 31st state', 'nodes', (s) => {
    while (s.nodes.length < 35) addPart(s)
  }],
  ['a 21st mark', 'nodes', (s) => {
    while (s.nodes.length < 24) addMark(s)
  }],
  ['a 61st link', 'edges', (s) => {
    while (s.edges.length < 61) addLink(s)
  }],
  ['a 17th composite state', 'groups', (s) => {
    while (s.groups.length < 17) {
      addPart(s)
      wrapLast(s)
    }
  }],
]

test('30 states, 20 marks, 60 links and 16 composite states can be published', () => roundTrip(full))
rejects(scene, over.map(([name, list, change]) => [name, '$.' + list, change]))

function surround(s, levels) {
  for (let level = 2; level <= levels; level++) {
    const id = 'level ' + level
    s.groups.at(-1).parent = id
    s.groups.push({ id, label: id, nodes: [], inside: null })
    for (const { width: w, height: h, groups } of drawings(s))
      groups.push({ id, x: 0, y: 0, w, h, headingX: 8, headingY: 20, headingWidth: 50 })
  }
}
test('composite states can be four levels deep', () => roundTrip(changed(scene, (s) => surround(s, 4))))
rejects(scene, [['a fifth level of composite states', '$.groups', (s) => surround(s, 5)]])

const opening = changed(value(validateScene(flow)), (s) => (s.nodes[0].inside = { type: 'state', count: 30 }))
test('a flowchart part can say it opens 30 states', () => roundTrip(opening))
rejects(opening, [['a part that opens 31 states', '$.nodes[0].inside', (s) => s.nodes[0].inside.count++]])

/** What the index says about one view. It knows which parts are marks, and not which mark each one is. */
const entry = ({ nodes, groups, edges }) => ({
  figureId: 'store-v1', path: 'store.orders', title: 'Orders', type: 'state',
  nodes: nodes.map(({ id, mark }) => ({ id, inside: null, outside: false, ...(mark && { mark: true }) })),
  groups: groups.map(({ id, nodes }) => ({ id, nodes, inside: null })),
  edges: edges.map(({ id, from, to }) => ({ id, from, to })),
})
const indexOf = (child, count) => ({
  version: 1,
  scope: 'store',
  views: [
    {
      figureId: 'store-v0', path: 'store', title: 'Store', groups: [], edges: [],
      nodes: [{ id: 'orders', inside: { type: 'state', count }, outside: false }],
    },
    entry(child),
  ],
})
const store = indexOf(both, 3)

test('a flowchart part opens three states, and the four marks beside them are not counted', () => {
  indexRoundTrip(store)
  const [root, orders] = JSON.parse(value(encodeIndex(store))).views
  assert.deepEqual(root.nodes[0].inside, { type: 'state', count: 3 })
  assert.equal(orders.type, 'state')
  assert.deepEqual(orders.nodes.filter((n) => n.mark === true).map((n) => n.id), [
    'check', 'start of diagram', 'start of Shipping', 'end of diagram',
  ])
})

rejectsIndex(store, [
  ['a count that includes the marks', '$.views', (root) => (root.nodes[0].inside.count = 7)],
  ['the count of a flowchart for a state diagram', '$.views', (root) => (root.nodes[0].inside = 3)],
  ['a count of 31 states', '$.views[0].nodes[0].inside', (root) => (root.nodes[0].inside.count = 31)],
  ['a mark that no longer says it is one', '$.views', (_, orders) => delete orders.nodes[3].mark],
  ['the name of a mark', '$.views[1].nodes[3].mark', (_, orders) => (orders.nodes[3].mark = 'choice')],
  ['a mark in a flowchart', '$.views[0].nodes[1]', (root) => {
    root.nodes.push({ id: 'dot', inside: null, outside: false, mark: true })
  }],
  ['a mark that opens a view, even when that view is there', '$.views', (_, orders, views) => {
    orders.nodes[3].inside = { type: 'flowchart', count: 1 }
    views.push({
      figureId: 'store-v2', path: 'store.orders.check', title: 'Check', groups: [], edges: [],
      nodes: [{ id: 'card', inside: null, outside: false }],
    })
  }],
  ['a state diagram with nothing but marks', '$.views[1].nodes', (_, orders) => {
    Object.assign(orders, { nodes: orders.nodes.filter((n) => n.mark), groups: [], edges: [] })
  }],
  ['a link from a composite state to itself', '$.views[1].edges', (_, orders) => {
    orders.edges[2].from = 'Shipping'
  }],
])

test('the index carries a state diagram at its limits', () => indexRoundTrip(indexOf(full, 30)))
for (const [name, list, change] of over)
  test('the index refuses ' + name, () => {
    const child = changed(scene, change)
    const input = indexOf(child, Math.min(30, child.nodes.filter((n) => !n.mark).length))
    refused(encodeIndex(input), '$.views[1].' + list)
    refused(decodeIndex(JSON.stringify(input)), '$.views[1].' + list)
  })
