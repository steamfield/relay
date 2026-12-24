/** A published ER diagram has to agree with both of its drawings, and no other type can carry fields. */
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { decodeIndex, decodeScene, encodeIndex, encodeScene, validateScene } from '@steamfield/relay/payload'
import flowchart from './fixtures/scenes/scene.json' with { type: 'json' }
import { value } from './fixtures.mjs'
import { scene } from './er-fixtures.mjs'
import { scene as sequence } from './sequence-fixtures.mjs'
import { scene as state } from './state-fixtures.mjs'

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

function rejects(what, original, cases) {
  for (const [name, place, change] of cases)
    test(what + ' refuses ' + name, () => {
      value(validateScene(original))
      const input = changed(original, change)
      refused(validateScene(input), place)
      refused(encodeScene(input), place)
      refused(decodeScene(JSON.stringify(input)), place)
    })
}

const drawings = (s) => Object.values(s.layouts)
const eachBox = (s, i, change) => drawings(s).forEach(({ boxes }) => change(boxes[i]))
const eachRoute = (s, i, change) => drawings(s).forEach(({ routes }) => change(routes[i]))

/** Moves a link and keeps its distances right, so only its ends and words are in question. */
function draw(route, corners) {
  let length = 0
  route.points = corners.map(([x, y]) => ({ x, y }))
  route.distances = corners.map(([x, y], i) => {
    const [px, py] = corners[i - 1] ?? [x, y]
    return (length += Math.hypot(x - px, y - py))
  })
}

test('the store survives publishing with its keys, comments, crow’s feet and the words beside them', () => {
  const wire = value(encodeScene(structuredClone(scene)))
  assert.deepEqual(value(decodeScene(wire)), scene)
  const { type, story, nodes, edges } = JSON.parse(wire)
  assert.deepEqual([type, story], ['er', null])
  assert.deepEqual(nodes[0].sections[0].rows[2], {
    name: 'email', type: 'string', keys: ['unique'], comment: 'Where the receipt goes',
  })
  assert.deepEqual(nodes[3].sections[0].rows[0].keys, ['primary', 'foreign'])
  assert.deepEqual([edges[3].ends, edges[3].endWords], [
    { from: 'one', to: 'maybe' },
    { from: 'one', to: 'one or none' },
  ])
})

test('a table keeps its author’s color, and the figure its title and description', () => {
  roundTrip(changed(scene, (s) => {
    s.nodes[0].paint = { fill: { light: '#ffeecc', dark: '#332200' } }
    s.accessible = { title: 'The store', description: 'What the shop keeps about an order.' }
  }))
})

/** One table with this many fields and no links. It draws ten at most, 22 px apart. */
function tableOf(count) {
  const rows = Array.from({ length: count }, (_, i) => ({ name: 'field_' + (i + 1), type: 'int' }))
  const place = ({ name, type }, i) => ({ y: 53 + 22 * i, lines: [name], type: [type] })
  const drawn = rows.slice(0, 10).map(place)
  return changed(scene, (s) => {
    Object.assign(s, { nodes: [s.nodes[0]], edges: [] })
    s.nodes[0].sections = [{ kind: 'fields', rows }]
    for (const layout of drawings(s)) {
      const section = { rows: drawn, ...(count > 10 && { more: { y: 273, count: count - 10 } }) }
      Object.assign(layout, { height: 400, routes: [], boxes: [layout.boxes[0]] })
      Object.assign(layout.boxes[0], { h: 290, detailY: 290, sections: [section] })
    }
  })
}

test('ten fields are all drawn', () => roundTrip(tableOf(10)))
test('a table with eleven fields publishes all of them, and draws ten', () => roundTrip(tableOf(11)))
test('a table can have 40 fields, and then 30 aren’t drawn', () => roundTrip(tableOf(40)))

test('a table without fields has no sections', () => {
  roundTrip(changed(scene, (s) => {
    delete s.nodes[0].sections
    eachBox(s, 0, (box) => delete box.sections)
  }))
})

test('two fields can have the same name, as Mermaid allows', () => {
  roundTrip(changed(scene, (s) => {
    s.nodes[0].sections[0].rows[1].name = 'id'
    eachBox(s, 0, ({ sections }) => (sections[0].rows[1].lines = ['id']))
  }))
})

test('a long name breaks into lines, and its type can take a line under it', () => {
  roundTrip(changed(scene, (s) => {
    const field = { name: 'n'.repeat(80), type: 't'.repeat(80), comment: 'c'.repeat(200) }
    s.nodes[0].sections[0].rows[3] = field
    eachBox(s, 0, ({ sections }) => {
      const halves = (letter) => [letter.repeat(40), letter.repeat(40)]
      for (const [i, row] of sections[0].rows.entries()) row.y = 30 + i * 10
      sections[0].rows[3] = { y: 60, lines: halves('n'), typeY: 96, type: halves('t') }
    })
  }))
})

const field = (s) => s.nodes[0].sections[0].rows[0]
rejects('a table', scene, [
  ['a name of 81 characters for a field', '$.nodes[0].sections', (s) => {
    field(s).name = 'n'.repeat(81)
    eachBox(s, 0, ({ sections }) => (sections[0].rows[0].lines = ['n'.repeat(81)]))
  }],
  ['a type of 81 characters', '$.nodes[0].sections', (s) => {
    field(s).type = 't'.repeat(81)
    eachBox(s, 0, ({ sections }) => (sections[0].rows[0].type = ['t'.repeat(81)]))
  }],
  ['a comment of 201 characters', '$.nodes[0].sections', (s) => (field(s).comment = 'c'.repeat(201))],
  ['an empty list of keys', '$.nodes[0].sections', (s) => (field(s).keys = [])],
  ['keys out of order', '$.nodes[3].sections', (s) => s.nodes[3].sections[0].rows[0].keys.reverse()],
  ['the same key twice', '$.nodes[0].sections', (s) => (field(s).keys = ['primary', 'primary'])],
  ['the visibility of a class member', '$.nodes[0].sections', (s) => (field(s).visibility = 'private')],
  ['methods', '$.nodes[0].sections', (s) => (s.nodes[0].sections[0].kind = 'methods')],
  ['a second list of fields', '$.nodes[0].sections', (s) => {
    s.nodes[0].sections.push(structuredClone(s.nodes[0].sections[0]))
    eachBox(s, 0, ({ sections }) => sections.push(structuredClone(sections[0])))
  }],
  ['a list of fields with none in it', '$.nodes[0].sections', (s) => {
    s.nodes[0].sections[0].rows = []
    eachBox(s, 0, ({ sections }) => (sections[0].rows = []))
  }],
  ['the outline of another shape', '$.nodes[0]', (s) => (s.nodes[0].shape = 'round')],
  ['a job, which would give it a color', '$.nodes[0]', (s) => (s.nodes[0].kind = 'queue')],
  ['the rows of a status board, even ones its drawings show', '$.nodes[0]', (s) => {
    s.nodes[0].rows = ['order']
    s.nodes[2].status = true
    eachBox(s, 0, (box) => (box.rows = [{ id: 'order', y: 5, h: 10, lines: ['Order'] }]))
  }],
])

const top = '$.layouts.wide.boxes[0]'
const drawnRows = (s) => s.layouts.wide.boxes[0].sections[0].rows
rejects('a drawing', scene, [
  ['a table without its fields', top, (s) => delete s.layouts.wide.boxes[0].sections],
  ['fields the table doesn’t have', '$.layouts.compact.boxes[0]', (s) => {
    delete s.nodes[0].sections
    delete s.layouts.wide.boxes[0].sections
  }],
  ['a field that isn’t in the table', top, (s) => (drawnRows(s)[1].lines = ['phone'])],
  ['fields in another order', top, (s) => {
    const [first, second] = drawnRows(s)
    Object.assign(drawnRows(s), [{ ...second, y: first.y }, { ...first, y: second.y }])
  }],
  ['another type beside a field', top, (s) => (drawnRows(s)[0].type = ['string'])],
  ['a field below its table', top, (s) => (drawnRows(s)[3].y = 133)],
  ['a type below its table', top, (s) => (drawnRows(s)[3].typeY = 133)],
  ['a field left out without a word', '$.layouts.compact.boxes[0]', (s) => {
    s.layouts.compact.boxes[0].sections[0].rows.pop()
  }],
  ['“more” under a table that shows everything', top, (s) => {
    s.layouts.wide.boxes[0].sections[0].more = { y: 130, count: 1 }
  }],
  ['the plate of methods', top, (s) => (s.layouts.wide.boxes[0].sections[0].plate = { y: 60, h: 30 })],
])

const more = (s) => s.layouts.wide.boxes[0].sections[0]
rejects('a drawing of eleven fields', tableOf(11), [
  ['ten of them with no “more”', top, (s) => delete more(s).more],
  ['a wrong count of the rest', top, (s) => (more(s).more.count = 2)],
  ['nine of them, even when the count of the rest is right', top, (s) => {
    more(s).rows.pop()
    more(s).more.count = 2
  }],
  ['all of them', top, (s) => {
    more(s).rows.push({ y: 273, lines: ['field_11'], type: ['int'] })
    delete more(s).more
  }],
  ['“more” below the table', top, (s) => (more(s).more.y = 291)],
  ['“more” among the fields', top, (s) => (more(s).more.y = 251)],
])

/** Adds a link that is one to any number, drawn along these corners with its words at these two points. */
function join(s, from, to, ...places) {
  const id = from + '>' + to
  s.edges.push({ ...s.edges[0], id, from, to, label: '' })
  for (const [i, { corners, words }] of places.entries()) {
    const [first, last] = words.map(([x, y]) => ({ x, y, anchor: 'start' }))
    const ends = { from: { ...first, lines: ['one'] }, to: { ...last, lines: ['any number'] } }
    const route = { key: id, label: null, ends }
    draw(route, corners)
    drawings(s)[i].routes.push(route)
  }
}

test('a table can link to itself, with words at both ends', () => {
  roundTrip(changed(scene, (s) => join(s, 'item', 'item',
    { corners: [[659, 300], [689, 300], [689, 380], [659, 380]], words: [[665, 288], [665, 401]] },
    { corners: [[234, 740], [264, 740], [264, 800], [234, 800]], words: [[240, 728], [240, 821]] })))
})

test('a link to a group ends on its outline, with its words there', () => {
  roundTrip(changed(scene, (s) => {
    s.nodes[1].group = 'homes'
    s.groups.push({ id: 'homes', label: 'Homes', nodes: ['address'], inside: null })
    const heading = { headingX: 12, headingWidth: 40 }
    s.layouts.wide.groups.push({ id: 'homes', x: 4, y: 240, w: 250, h: 198, headingY: 260, ...heading })
    s.layouts.compact.groups.push({ id: 'homes', x: 0, y: 200, w: 240, h: 182, headingY: 215, ...heading })
    join(s, 'customer', 'homes',
      { corners: [[40, 146], [40, 240]], words: [[54, 163], [54, 232]] },
      { corners: [[40, 136], [40, 200]], words: [[54, 153], [54, 192]] })
  }))
})

test('an end with no mark has no words, and the other end keeps its own', () => {
  roundTrip(changed(scene, (s) => {
    s.edges[0].ends.from = 'none'
    delete s.edges[0].endWords.from
    eachRoute(s, 0, ({ ends }) => delete ends.from)
  }))
})

test('words at an end can break into lines', () => {
  roundTrip(changed(scene, (s) => (s.layouts.compact.routes[0].ends.to.lines = ['any', 'number'])))
})

test('a link’s text can point left in one drawing and up in the other', () => {
  roundTrip(changed(scene, (s) => {
    assert.equal(s.layouts.compact.routes[2].reads, 'up')
    Object.assign(s.layouts.wide.routes[2], { label: { x: 290, y: 345 }, reads: 'left' })
  }))
})

rejects('a link between tables', scene, [
  ['an arrow', '$.edges[0]', (s) => (s.edges[0].ends.to = 'arrow')],
  ['no ends, which would mean an arrow', '$.edges[0]', (s) => delete s.edges[0].ends],
  ['the triangle of a class diagram', '$.edges[0]', (s) => (s.edges[0].ends.to = 'triangle')],
  ['a crow’s foot whose words say another number', '$.edges[0]', (s) => (s.edges[0].ends.to = 'some')],
  ['a crow’s foot without words', '$.edges[0]', (s) => {
    delete s.edges[0].endWords.to
    eachRoute(s, 0, ({ ends }) => delete ends.to)
  }],
  ['words at an end with no mark', '$.edges[0]', (s) => (s.edges[0].ends.from = 'none')],
])

const line = '$.layouts.wide.routes'
const start = (s) => s.layouts.wide.routes[0].ends.from
rejects('a drawing', scene, [
  ['a link without the words at one end', line, (s) => delete s.layouts.wide.routes[0].ends.to],
  ['other words at an end than the link has', line, (s) => (start(s).lines = ['any number'])],
  ['words that aren’t at a start or an end', line, (s) => (start(s).anchor = 'middle')],
  ['the words of an end at the other end', line, (s) => (start(s).x = 400)],
  ['an arrow for text that reads down', line, (s) => (s.layouts.wide.routes[1].reads = 'down')],
  ['an arrow for a link without text', line, (s) => {
    s.edges[1].label = ''
    eachRoute(s, 1, (route) => (route.label = null))
    s.layouts.wide.routes[1].reads = 'up'
  }],
])

const apart = (s, distance) => Object.assign(start(s), { x: 244, y: 64 - distance })
test('words can be 24 px from the end of their link', () => roundTrip(changed(scene, (s) => apart(s, 24))))
rejects('a drawing', scene, [['words 25 px from the end of their link', line, (s) => apart(s, 25)]])

/** The store is paid for at the right edge of the page, and an address is at its lower edge. */
const atEdges = changed(scene, ({ layouts: { wide } }) => {
  draw(wide.routes[3], [[659, 64], [1084, 64], [1084, 80], [1074, 80]])
  Object.assign(wide.routes[3].ends.to, { x: 1086, y: 70, anchor: 'start' })
  draw(wide.routes[1], [[129, 146], [129, 200], [280, 200], [280, 420], [244, 420]])
  Object.assign(wide.routes[1].ends.to, { x: 250, y: 435 })
})
rejects('a drawing', atEdges, [
  ['words past its right edge', line, (s) => (s.layouts.wide.routes[3].ends.to.x = 1089)],
  ['a second line of words under its lower edge', line, (s) => {
    s.layouts.wide.routes[1].ends.to.lines = ['any', 'number']
  }],
])

rejects('an ER diagram', scene, [
  ['a story', '$.story', (s) => (s.story = structuredClone(flowchart.story))],
  ['the direction left to layout', '$', (s) => (s.anyDirection = true)],
])

const tableRows = [{ kind: 'fields', rows: [{ name: 'id', type: 'int' }] }]
const placedRows = [{ rows: [{ y: 53, lines: ['id'], type: ['int'] }] }]
const words = () => ({ x: 1, y: 1, lines: ['one'], anchor: 'start' })
for (const [name, original] of Object.entries({ flowchart, sequence, state }))
  rejects('a ' + (name === 'state' ? 'state diagram' : name), original, [
    ['fields, even ones its drawings show', '$.nodes[0]', (s) => {
      s.nodes[0].sections = tableRows
      eachBox(s, 0, (box) => (box.sections = placedRows))
    }],
    ['fields that only a drawing has', '$.layouts.wide.boxes[0]', (s) => {
      s.layouts.wide.boxes[0].sections = placedRows
    }],
    ['a crow’s foot', '$.edges[0]', (s) => (s.edges[0].ends = { from: 'none', to: 'any' })],
    ['words at the ends of a link', '$.edges[0]', (s) => {
      s.edges[0].endWords = { from: 'one' }
      eachRoute(s, 0, (route) => (route.ends = { from: words() }))
    }],
    ['words at an end that only a drawing has', line, (s) => {
      s.layouts.wide.routes[0].ends = { from: words() }
    }],
    ['an arrow beside a link’s text', line, (s) => (s.layouts.wide.routes[0].reads = 'up')],
  ])

function addTable(s) {
  const { sections, ...plain } = s.nodes[0]
  const id = 'table ' + (s.nodes.length + 1)
  s.nodes.push({ ...plain, id, label: id })
  for (const layout of drawings(s)) {
    const { sections, ...box } = layout.boxes[0]
    layout.boxes.push({ ...box, id, x: 8, y: layout.height, h: 40, detailY: 40, lines: [id] })
    layout.height += 60
  }
}

/** Adds a table with a group of its own around it. */
function addGroup(s) {
  addTable(s)
  const id = 'group ' + (s.groups.length + 1)
  const table = s.nodes.at(-1)
  table.group = id
  s.groups.push({ id, label: id, nodes: [table.id], inside: null })
  for (const { boxes, groups } of drawings(s)) {
    const { x, y, w, h } = boxes.at(-1)
    groups.push({ id, x, y, w, h, headingX: x, headingY: y, headingWidth: 10 })
  }
}

function addLink(s) {
  const id = 'customer>order#' + (s.edges.filter((e) => e.from === 'customer' && e.to === 'order').length + 1)
  s.edges.push({ ...s.edges[0], id })
  for (const { routes } of drawings(s)) routes.push({ ...routes[0], key: id })
}

const upTo = (list, count, add) => (s) => {
  while (s[list].length < count) add(s)
}
const full = changed(scene, (s) => {
  upTo('groups', 16, addGroup)(s)
  upTo('nodes', 30, addTable)(s)
  upTo('edges', 60, addLink)(s)
})
const over = [
  ['a 31st table', 'nodes', upTo('nodes', 31, addTable)],
  ['a 61st link', 'edges', upTo('edges', 61, addLink)],
  ['a 17th group', 'groups', upTo('groups', 17, addGroup)],
]
test('30 tables, 60 links and 16 groups can be published', () => roundTrip(full))
rejects('an ER diagram', scene, over.map(([name, list, change]) => [name, '$.' + list, change]))
rejects('an ER diagram', tableOf(40), [
  ['a 41st field', '$.nodes[0].sections', (s) => {
    s.nodes[0].sections[0].rows.push({ name: 'field_41', type: 'int' })
    eachBox(s, 0, ({ sections }) => sections[0].more.count++)
  }],
])

const opening = changed(value(validateScene(flowchart)), (s) => {
  s.nodes[0].inside = { type: 'er', count: 30 }
})
test('a flowchart part can say it opens 30 tables', () => roundTrip(opening))
rejects('a flowchart', opening, [
  ['a part that opens 31 tables', '$.nodes[0].inside', (s) => s.nodes[0].inside.count++],
])
test('a table can say it opens a flowchart', () => {
  roundTrip(changed(scene, (s) => (s.nodes[0].inside = { type: 'flowchart', count: 2 })))
})

/** A flowchart whose order store opens to these tables. */
const indexOf = ({ nodes, groups, edges }, count) => ({
  version: 1,
  scope: 'shop',
  views: [
    {
      figureId: 'shop-v0', path: 'shop', title: 'Shop', groups: [], edges: [],
      nodes: [{ id: 'store', inside: { type: 'er', count }, outside: false }],
    },
    {
      figureId: 'shop-v1', path: 'shop.store', title: 'Order store', type: 'er',
      nodes: nodes.map(({ id }) => ({ id, inside: null, outside: false })),
      groups: groups.map(({ id, nodes }) => ({ id, nodes, inside: null })),
      edges: edges.map(({ id, from, to }) => ({ id, from, to })),
    },
  ],
})

test('the index says the order store holds six tables', () => {
  const store = indexOf(scene, 6)
  indexRoundTrip(store)
  const [shop, tables] = JSON.parse(value(encodeIndex(store))).views
  assert.deepEqual([shop.nodes[0].inside, tables.type], [{ type: 'er', count: 6 }, 'er'])
})
test('the index carries an ER diagram at its limits', () => indexRoundTrip(indexOf(full, 30)))

for (const [name, place, change] of [
  ['a wrong count of tables', '$.views', ([shop]) => (shop.nodes[0].inside.count = 5)],
  ['the count of a flowchart for an ER diagram', '$.views', ([shop]) => (shop.nodes[0].inside = 6)],
  ['an ER diagram that doesn’t say its type', '$.views', ([, tables]) => delete tables.type],
  ['a table that is a mark', '$.views[1].nodes', ([, tables]) => (tables.nodes[0].mark = true)],
  ['a table that is a note, even when it isn’t counted', '$.views[1].nodes', ([shop, tables]) => {
    tables.nodes[0].note = true
    shop.nodes[0].inside.count = 5
  }],
  ...over.map(([name, list, change]) => [name, '$.views[1].' + list, (views) => {
    views[1] = indexOf(changed(scene, change), 6).views[1]
  }]),
])
  test('the index refuses ' + name, () => {
    const input = changed(indexOf(scene, 6), ({ views }) => change(views))
    refused(encodeIndex(input), place)
    refused(decodeIndex(JSON.stringify(input)), place)
  })
