/** A published class diagram has to agree with both drawings. er-payload.test.mjs has what tables share. */
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { decodeIndex, decodeScene, encodeIndex, encodeScene, validateScene } from '@steamfield/relay/payload'
import flowchart from './fixtures/scenes/scene.json' with { type: 'json' }
import { scene } from './class-fixtures.mjs'
import { scene as er } from './er-fixtures.mjs'
import { value } from './fixtures.mjs'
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

const drawings = (s) => [s.layouts.wide, s.layouts.compact]
const eachBox = (s, i, change) => drawings(s).forEach(({ boxes }) => change(boxes[i]))
const eachRoute = (s, i, change) => drawings(s).forEach(({ routes }) => change(routes[i]))

/** A path through these corners, with its distances. */
function path(corners) {
  let length = 0
  return {
    points: corners.map(([x, y]) => ({ x, y })),
    distances: corners.map(([x, y], i) => {
      const [px, py] = corners[i - 1] ?? [x, y]
      return (length += Math.hypot(x - px, y - py))
    }),
  }
}

test('the order code survives publishing with its members, marks and the words on its links', () => {
  const wire = value(encodeScene(structuredClone(scene)))
  assert.deepEqual(value(decodeScene(wire)), scene)
  const { type, story, nodes, edges } = JSON.parse(wire)
  assert.deepEqual([type, story], ['class', null])
  assert.deepEqual(nodes[1].sections[1], {
    kind: 'methods',
    rows: [
      { name: 'add(line)', visibility: 'public' },
      { name: 'pay(method)', type: 'Receipt', visibility: 'public' },
      { name: 'nextNumber()', type: 'String', visibility: 'public', static: true },
    ],
  })
  assert.equal(nodes[2].sections[0].rows[0].abstract, true)
  assert.deepEqual(edges.map((e) => [e.label, e.ends.to, e.relation]), [
    ['is part of', 'diamond', true],
    ['uses', 'open', true],
    ['acts as', 'triangle', true],
    ['places', 'open', undefined],
    ['belongs to', 'hollow-diamond', true],
    ['is a kind of', 'triangle', true],
  ])
})

test('a member can be for its package, or not say who can use it', () => {
  roundTrip(changed(scene, (s) => {
    const [quantity, price] = s.nodes[0].sections[0].rows
    quantity.visibility = 'package'
    delete price.visibility
  }))
})

const members = '$.nodes[0].sections'
const field = (s) => s.nodes[0].sections[0].rows[0]
rejects('a class', scene, [
  ['the keys of a table', members, (s) => (field(s).keys = ['primary'])],
  ['a visibility Mermaid doesn’t have', members, (s) => (field(s).visibility = 'internal')],
  ['methods before fields, even when both drawings agree', members, (s) => {
    s.nodes[0].sections.reverse()
    eachBox(s, 0, (box) => (box.sections = [
      { plate: { y: 33, h: 31 }, rows: [{ y: 53, lines: ['total()'], type: ['Money'] }] },
      {
        rows: [
          { y: 85, lines: ['quantity'], type: ['int'] },
          { y: 107, lines: ['price'], type: ['Money'] },
        ],
      },
    ]))
  }],
  ['a second list of methods', '$.nodes[2].sections', (s) => {
    const { sections } = s.nodes[2]
    sections.push({ kind: 'methods', rows: sections[0].rows.splice(1) })
    eachBox(s, 2, (box) => (box.sections = [
      { plate: { y: 55, h: 26 }, rows: [{ y: 75, lines: ['pay(amount)'], type: ['Receipt'] }] },
      { plate: { y: 82, h: 26 }, rows: [{ y: 97, lines: ['refund(amount)'], type: ['Receipt'] }] },
    ]))
  }],
  ['a list of methods with none in it', members, (s) => {
    s.nodes[0].sections[1].rows = []
    eachBox(s, 0, ({ sections }) => (sections[1].rows = []))
  }],
])

const top = '$.layouts.wide.boxes[0]'
const drawn = (s, i = 0) => s.layouts.wide.boxes[i].sections
rejects('a drawing', scene, [
  ['methods without their plate', top, (s) => delete drawn(s)[1].plate],
  ['a plate behind the fields', top, (s) => (drawn(s)[0].plate = { y: 38, h: 43 })],
  ['a plate that covers the last field', top, (s) => (drawn(s)[1].plate = { y: 70, h: 48 })],
  ['a plate that starts under its first method', top, (s) => (drawn(s)[1].plate = { y: 108, h: 10 })],
  ['a plate that ends above its last method', top, (s) => (drawn(s)[1].plate = { y: 87, h: 19 })],
  ['a plate past the end of the class', top, (s) => (drawn(s)[1].plate = { y: 87, h: 38 })],
  ['a plate over the name of a class without fields', '$.layouts.wide.boxes[2]', (s) => {
    drawn(s, 2)[0].plate = { y: 20, h: 88 }
  }],
  ['a return type under the plate', top, (s) => (drawn(s)[1].rows[0].typeY = 120)],
  ['methods without the fields above them', top, (s) => drawn(s).shift()],
  ['a method without the type it returns', top, (s) => delete drawn(s)[1].rows[0].type],
  ['a type for a method that has none', '$.layouts.wide.boxes[1]', (s) => {
    drawn(s, 1)[1].rows[0].type = ['Receipt']
  }],
  ['a place for the type of a method that has none', '$.layouts.wide.boxes[1]', (s) => {
    drawn(s, 1)[1].rows[0].typeY = 118
  }],
])

/** One class with this many fields and methods, drawing some of each, in rows of 22 px as in the mock. */
function classOf([fieldCount, methodCount], [fieldsDrawn, methodsDrawn]) {
  const names = (word, count) => Array.from({ length: count }, (_, i) => word + (i + 1))
  const sections = []
  const placed = []
  let next = 53
  const add = (kind, all, count) => {
    if (!all.length) return
    if (kind === 'methods') next += fieldCount ? 10 : 4
    const start = next
    const rows = all.slice(0, count).map((name, i) => ({ y: start + 22 * i, lines: [name] }))
    next += 22 * count
    const more = all.length > count && { y: next, count: all.length - count }
    if (more) next += 22
    sections.push({ kind, rows: all.map((name) => ({ name })) })
    const plate = kind === 'methods' && { plate: { y: start - 20, h: next - start + 9 } }
    placed.push({ ...plate, rows, ...(more && { more }) })
  }
  add('fields', names('field', fieldCount), fieldsDrawn)
  add('methods', names('method', methodCount).map((name) => name + '()'), methodsDrawn)
  const h = next - (methodCount ? 5 : 9)
  return changed(scene, (s) => {
    Object.assign(s, { nodes: [{ ...s.nodes[0], sections }], edges: [] })
    for (const layout of drawings(s)) {
      const box = { ...layout.boxes[0], h, detailY: h, sections: structuredClone(placed) }
      Object.assign(layout, { height: 600, routes: [], boxes: [box] })
    }
  })
}

for (const [name, has, draws] of [
  ['ten members are all drawn, also with one method', [9, 1], [9, 1]],
  ['one field too many leaves out a field, and all three methods stay', [8, 3], [7, 3]],
  ['a class with fewer than three methods draws them all', [12, 2], [8, 2]],
  ['methods get the rows that fields don’t need', [4, 10], [4, 6]],
  ['a class with eight of each leaves out some of both', [8, 8], [7, 3]],
  ['a class with only methods draws ten of them', [0, 12], [0, 10]],
  ['fields and methods can be 40 together', [25, 15], [7, 3]],
])
  test(name, () => roundTrip(classOf(has, draws)))

for (const [name, has, draws] of [
  ['ten of each, because both share one limit', [12, 12], [10, 10]],
  ['eleven members in all', [8, 8], [8, 3]],
  ['two of its eight methods', [8, 8], [8, 2]],
  ['nine members when it has more', [8, 8], [6, 3]],
])
  test('a drawing of a long class refuses ' + name, () => {
    value(validateScene(classOf(has, [7, 3])))
    refused(validateScene(classOf(has, draws)), '$.layouts.wide.boxes[0]')
  })
test('a class refuses a 41st member, though neither section has 40', () => {
  value(validateScene(classOf([25, 15], [7, 3])))
  refused(validateScene(classOf([26, 15], [7, 3])), '$.nodes[0]')
})

// Seven fields and "1 more" end at 207, the plate goes from 219 to 316, and its "5 more" is at 305.
rejects('a drawing of eight fields and eight methods', classOf([8, 8], [7, 3]), [
  ['each “more” on the other section', top, (s) => {
    Object.assign(drawn(s)[0].more, { count: 5 })
    Object.assign(drawn(s)[1].more, { count: 1 })
  }],
  ['one “more” for both sections', top, (s) => {
    delete drawn(s)[0].more
    drawn(s)[1].more.count = 6
  }],
  ['the “more” of the fields on the plate', top, (s) => (drawn(s)[0].more.y = 225)],
  ['the “more” of the methods under the plate', top, (s) => (drawn(s)[1].more.y = 318)],
])

for (const [label, end, style] of [
  ['is part of', 'diamond', 'dotted'],
  ['belongs to', 'hollow-diamond', 'dotted'],
  ['knows about', 'open', 'solid'],
  ['is linked to', 'none', 'solid'],
  ['is related to', 'none', 'dotted'],
])
  test('Relay can say “' + label + '” on a ' + style + ' link that ends in ' + end, () => {
    const ends = { from: 'none', to: end }
    roundTrip(changed(scene, (s) => Object.assign(s.edges[5], { label, style, ends })))
  })

for (const [name, change] of [
  ['Relay’s words are the same with the mark at the first-named class', (s) => {
    s.edges[5].ends = { from: 'triangle', to: 'none' }
  }],
  ['an author can write the very words Relay would', (s) => delete s.edges[5].relation],
  ['a link with a mark at both ends has no words from Relay', (s) => {
    Object.assign(s.edges[5], { ends: { from: 'diamond', to: 'open' }, label: '' })
    delete s.edges[5].relation
    eachRoute(s, 5, (route) => (route.label = null))
  }],
  ['an author’s text stays on a link with a mark at both ends', (s) => (s.edges[3].ends.from = 'diamond')],
  ['a link without marks can have a number at one end', (s) => {
    s.edges[3].ends.to = 'none'
    delete s.edges[3].endWords.from
    eachRoute(s, 3, ({ ends }) => delete ends.from)
  }],
])
  test(name, () => roundTrip(changed(scene, change)))

/** What the author wrote at the end of "places", in both drawings. */
function numbered(s, words, lines = [words]) {
  s.edges[3].endWords.to = words
  eachRoute(s, 3, ({ ends }) => (ends.to.lines = lines))
}
test('a number Relay has no words for stays as written', () => {
  roundTrip(changed(scene, (s) => numbered(s, '2..5')))
})
test('words at an end can have 40 characters', () => {
  roundTrip(changed(scene, (s) => numbered(s, 'n'.repeat(40), ['n'.repeat(20), 'n'.repeat(20)])))
})

rejects('a link between classes', scene, [
  ['words of 41 characters at an end', '$.edges[3]', (s) => {
    numbered(s, 'n'.repeat(41), ['n'.repeat(20), 'n'.repeat(21)])
  }],
  ['a crow’s foot', '$.edges[3]', (s) => (s.edges[3].ends.to = 'any')],
  ['its author’s text as Relay’s', '$.edges[3]', (s) => (s.edges[3].relation = true)],
  ['Relay’s words for another mark', '$.edges[5]', (s) => (s.edges[5].ends.to = 'diamond')],
  ['Relay’s words for another line', '$.edges[5]', (s) => (s.edges[5].style = 'dotted')],
  ['words from Relay with a mark at both ends', '$.edges[5]', (s) => (s.edges[5].ends.from = 'triangle')],
  ['words from Relay that aren’t there', '$.edges[5]', (s) => {
    s.edges[5].label = ''
    eachRoute(s, 5, (route) => (route.label = null))
  }],
])

const line = '$.layouts.wide.routes'
rejects('a drawing', scene, [
  ['words at an end where the author wrote no number', line, (s) => {
    s.layouts.wide.routes[5].ends = { to: { x: 665, y: 328, lines: ['one'], anchor: 'start' } }
  }],
  ['an arrow beside the text, as tables have', line, (s) => (s.layouts.wide.routes[2].reads = 'up')],
])
rejects('a class diagram', scene, [
  ['a story', '$.story', (s) => (s.story = structuredClone(flowchart.story))],
])

const { sections: _, ...plain } = scene.nodes[0]
const small = (id, label, shape, more) => ({ ...plain, id, label, shape, ...more })
const place = (id, label, x, y, w, h) =>
  ({ id, x, y, w, h, titleY: 24, lines: [label], subtitle: [], detailY: h, details: [], rows: [] })

/** The order code with a note for a class, a free note, and `Printable ()-- BusinessCustomer : offers`. */
const noted = changed(scene, (s) => {
  const [first, second] = ['Has a credit check', 'Prices include tax']
  s.nodes.push(small('note 1', first, 'note', { attached: 'BusinessCustomer' }))
  s.nodes.push(small('note 2', second, 'note'), small('interface 1', 'Printable', 'round'))
  const id = 'interface 1>BusinessCustomer'
  const ends = { from: 'none', to: 'none' }
  const { relation, ...link } = s.edges[5]
  s.edges.push({ ...link, id, from: 'interface 1', label: 'offers', to: 'BusinessCustomer', ends })
  const [wide, compact] = drawings(s)
  wide.height = 534
  wide.boxes.push(place('note 1', first, 844, 410, 230, 40), place('note 2', second, 429, 470, 230, 40))
  wide.boxes.push(place('interface 1', 'Printable', 720, 470, 84, 48))
  wide.routes.push({ key: id, label: { x: 762, y: 430 }, ...path([[762, 470], [762, 380], [844, 380]]) })
  compact.height = 1404
  compact.boxes.push(place('note 1', first, 4, 1216, 230, 40), place('note 2', second, 4, 1360, 230, 40))
  compact.boxes.push(place('interface 1', 'Printable', 240, 1290, 84, 48))
  const up = path([[282, 1290], [282, 1140], [234, 1140]])
  compact.routes.push({ key: id, label: { x: 282, y: 1230 }, ...up })
})
const [attached, free, lollipop] = [6, 7, 8]

test('a class diagram can hold an attached note, a free one and a lollipop', () => roundTrip(noted))

function write(s, i, length) {
  s.nodes[i].label = 'a'.repeat(length)
  const lines = s.nodes[i].label.match(/.{1,25}/g)
  for (const layout of drawings(s)) {
    layout.height += 200
    Object.assign(layout.boxes[i], { lines, h: 190, detailY: 190 })
  }
}
test('a note can have 200 characters', () => roundTrip(changed(noted, (s) => write(s, free, 200))))

const card = '$.nodes[3]'
const addMethod = (i) => (s) => {
  s.nodes[i].sections = [{ kind: 'methods', rows: [{ name: 'print()' }] }]
  const drawn = { plate: { y: 26, h: 14 }, rows: [{ y: 36, lines: ['print()'] }] }
  eachBox(s, i, (box) => (box.sections = [drawn]))
}
const addSubtitle = (i) => (s) => {
  s.nodes[i].subtitle = 'interface'
  eachBox(s, i, (box) => (box.subtitle = ['interface']))
}
const opens = (i) => (s) => (s.nodes[i].inside = { type: 'class', count: 1 })
rejects('a class diagram', noted, [
  ['a note of 201 characters', '$.nodes[7]', (s) => write(s, free, 201)],
  ['a class whose name is as long as a note', card, (s) => {
    s.nodes[3].label = 'a'.repeat(81)
    eachBox(s, 3, (box) => (box.lines = ['a'.repeat(40), 'a'.repeat(41)]))
  }],
  ['a note with methods', '$.nodes[7]', addMethod(free)],
  ['a lollipop with methods', '$.nodes[8]', addMethod(lollipop)],
  ['a lollipop with a subtitle', '$.nodes[8]', addSubtitle(lollipop)],
  ['a note that opens a diagram', '$.nodes[7]', opens(free)],
  ['a lollipop that opens a diagram', '$.nodes[8]', opens(lollipop)],
  ['a class attached to another as a note is', card, (s) => (s.nodes[3].attached = 'Customer')],
  ['a note for a class that isn’t there', '$.nodes[6]', (s) => (s.nodes[attached].attached = 'missing')],
  ['a note for another note', '$.nodes[6]', (s) => (s.nodes[attached].attached = 'note 2')],
  ['a note for a lollipop', '$.nodes[6]', (s) => (s.nodes[attached].attached = 'interface 1')],
  ['a link to a note', '$.edges', (s) => {
    const id = 'note 2>BusinessCustomer'
    s.edges.push({ ...s.edges[6], id, from: 'note 2' })
    const [wide, compact] = drawings(s)
    const toWide = path([[659, 490], [700, 490], [700, 372], [844, 372]])
    const toCompact = path([[234, 1380], [310, 1380], [310, 1160], [234, 1160]])
    wide.routes.push({ key: id, label: { x: 700, y: 430 }, ...toWide })
    compact.routes.push({ key: id, label: { x: 304, y: 1190 }, ...toCompact })
  }],
  ['only a note, because then it has no class', '$.nodes', (s) => {
    Object.assign(s, { nodes: [s.nodes[free]], edges: [] })
    for (const layout of drawings(s)) Object.assign(layout, { boxes: [layout.boxes[free]], routes: [] })
  }],
])

/** Puts BusinessCustomer in the namespace Shop.Accounts, whose frames end at these heights. */
function inNamespace(s, wideEnd, compactEnd, ...more) {
  const nodes = ['BusinessCustomer', ...more]
  for (const node of s.nodes) if (nodes.includes(node.id)) node.group = 'Shop.Accounts'
  s.groups = [
    { id: 'Shop', label: 'Shop', nodes: [], inside: null },
    { id: 'Shop.Accounts', label: 'Accounts', nodes, parent: 'Shop', inside: null },
  ]
  const frame = (id, x, y, w, end) =>
    ({ id, x, y, w, h: end - y, headingX: x + 8, headingY: y + 18, headingWidth: 40 })
  const [wide, compact] = drawings(s)
  wide.groups = [frame('Shop', 832, 196, 254, wideEnd + 4), frame('Shop.Accounts', 838, 222, 242, wideEnd)]
  compact.groups = [
    frame('Shop', 0, 1010, 240, compactEnd + 2),
    frame('Shop.Accounts', 2, 1040, 236, compactEnd),
  ]
}
test('a class can be in a namespace in a namespace', () => {
  roundTrip(changed(scene, (s) => inNamespace(s, 404, 1206)))
})
const together = changed(noted, (s) => inNamespace(s, 456, 1262, 'note 1'))
test('a note is in the namespace of its class', () => roundTrip(together))
rejects('a class diagram', together, [
  ['a note outside the namespace of its class', '$.nodes[6]', (s) => {
    s.nodes[attached].group = null
    inNamespace(s, 404, 1206)
  }],
  ['a note for a namespace', '$.nodes[6]', (s) => (s.nodes[attached].attached = 'Shop.Accounts')],
])

const triangle = (s) => (s.edges[0].ends = { from: 'none', to: 'triangle' })
const relation = (s) => (s.edges[0].relation = true)
for (const [name, original] of Object.entries({ flowchart, sequence, 'state diagram': state }))
  rejects('a ' + name, original, [
    ['the triangle of a class diagram', '$.edges[0]', triangle],
    ['a link that says Relay wrote its text', '$.edges[0]', relation],
  ])
rejects('an ER diagram', er, [
  ['a link that says Relay wrote its text', '$.edges[0]', relation],
  ['a field without a type, even when both drawings agree', '$.nodes[0].sections', (s) => {
    delete s.nodes[0].sections[0].rows[0].type
    eachBox(s, 0, ({ sections }) => delete sections[0].rows[0].type)
  }],
])

/** Adds a part under everything else in both drawings. */
function addPart(s, id, shape, w = 230) {
  s.nodes.push(small(id, id, shape))
  for (const layout of drawings(s)) {
    layout.boxes.push(place(id, id, 8, layout.height, w, 48))
    layout.height += 60
  }
}
const addClass = (s) => addPart(s, 'Class ' + (s.nodes.length + 1), 'square')
const addNote = (s) => addPart(s, 'note ' + (s.nodes.length + 1), 'note')
/** Its link goes up beside the drawing to BusinessCustomer. */
function addLollipop(s) {
  const from = 'interface ' + (s.nodes.length + 1)
  const id = from + '>BusinessCustomer'
  addPart(s, from, 'round', 84)
  const link = { label: 'is linked to', ends: { from: 'none', to: 'none' } }
  s.edges.push({ ...s.edges[5], id, from, to: 'BusinessCustomer', ...link })
  for (const [i, { boxes, routes }] of drawings(s).entries()) {
    const y = boxes.at(-1).y + 24
    const [lane, side, end] = [[1084, 1074, 360], [310, 234, 1160]][i]
    const corners = [[92, y], [lane, y], [lane, end], [side, end]]
    routes.push({ key: id, label: { x: 150, y: y + 4 }, ...path(corners) })
  }
}
/** Adds a class with a namespace of its own. */
function addNamespace(s) {
  addClass(s)
  const { id: held } = s.nodes.at(-1)
  const id = 'Space' + (s.groups.length + 1)
  s.nodes.at(-1).group = id
  s.groups.push({ id, label: id, nodes: [held], inside: null })
  for (const { boxes, groups } of drawings(s)) {
    const { x, y, w, h } = boxes.at(-1)
    groups.push({ id, x, y, w, h, headingX: x, headingY: y, headingWidth: 10 })
  }
}
function addLink(s) {
  const same = s.edges.filter((e) => e.from === 'OrderLine' && e.to === 'Order').length
  const id = 'OrderLine>Order#' + (same + 1)
  s.edges.push({ ...s.edges[0], id })
  for (const { routes } of drawings(s)) routes.push({ ...routes[0], key: id })
}
const times = (count, add) => (s) => {
  for (let i = 0; i < count; i++) add(s)
}

/** The order code has six classes and six links. */
const full = changed(scene, (s) => {
  times(16, addNamespace)(s)
  times(8, addClass)(s)
  times(10, addNote)(s)
  times(10, addLollipop)(s)
  times(44, addLink)(s)
})
/** Each is one past a single limit. */
const over = [
  ['a 31st class', 'nodes', times(25, addClass), 31],
  ['a 21st note or lollipop', 'nodes', (s) => {
    times(10, addNote)(s)
    times(11, addLollipop)(s)
  }, 6],
  ['a 61st link', 'edges', times(55, addLink), 6],
  ['a 17th namespace', 'groups', times(17, addNamespace), 23],
]
test('30 classes, 20 notes and lollipops, 60 links and 16 namespaces can be published', () => roundTrip(full))
rejects('a class diagram', scene, over.map(([name, list, change]) => [name, '$.' + list, change]))

const opening = changed(value(validateScene(flowchart)), (s) => {
  s.nodes[0].inside = { type: 'class', count: 30 }
})
test('a flowchart part can say it opens 30 classes', () => roundTrip(opening))
rejects('a flowchart', opening, [
  ['a part that opens 31 classes', '$.nodes[0].inside', (s) => s.nodes[0].inside.count++],
])

/** What the index says about a class diagram. A lollipop isn't a class, so it says what a note does. */
const entry = ({ nodes, groups, edges }) => ({
  figureId: 'shop-v1', path: 'shop.payments', title: 'Payments', type: 'class',
  nodes: nodes.map(({ id, shape }) => ({
    id, inside: null, outside: false, ...(shape !== 'square' && { note: true }),
  })),
  groups: groups.map(({ id, nodes, parent }) => ({ id, nodes, inside: null, ...(parent && { parent }) })),
  edges: edges.map(({ id, from, to }) => ({ id, from, to })),
})
/** A flowchart whose payments part opens to these classes. */
const indexOf = (child, count) => ({
  version: 1,
  scope: 'shop',
  views: [
    {
      figureId: 'shop-v0', path: 'shop', title: 'Shop', groups: [], edges: [],
      nodes: [{ id: 'payments', inside: { type: 'class', count }, outside: false }],
    },
    entry(child),
  ],
})
const shop = indexOf(together, 6)

test('the index says a part holds six classes, and doesn’t count two notes and a lollipop', () => {
  indexRoundTrip(shop)
  const [root, code] = JSON.parse(value(encodeIndex(shop))).views
  assert.deepEqual([root.nodes[0].inside, code.type], [{ type: 'class', count: 6 }, 'class'])
  assert.deepEqual(code.nodes.filter((n) => n.note).map((n) => n.id), ['note 1', 'note 2', 'interface 1'])
})
test('the index carries a class diagram at its limits', () => indexRoundTrip(indexOf(full, 30)))

/** A class with a lollipop opens to classes with one of their own. Relay numbers each diagram’s from 1. */
const printers = changed(shop, ({ views }) => {
  const part = (id, more) => ({ id, inside: null, outside: false, ...more })
  const linked = (to) => ({
    nodes: [part(to), part('interface 1', { note: true })],
    edges: [{ id: 'interface 1>' + to, from: 'interface 1', to }],
    groups: [],
  })
  Object.assign(views[0], { type: 'class', ...linked('payments') })
  views[0].nodes[0].inside = { type: 'class', count: 1 }
  Object.assign(views[1], linked('Card'))
})
test('a lollipop isn’t the one beside the class its diagram is in', () => indexRoundTrip(printers))

for (const [name, original, place, change] of [
  ['a count with the notes and the lollipop', shop, '$.views', ([root]) => (root.nodes[0].inside.count = 9)],
  ['a lollipop that seems to be a class', shop, '$.views', ([, code]) => delete code.nodes[8].note],
  ['the mark of a state diagram', shop, '$.views[1].nodes', ([, code]) => (code.nodes[0].mark = true)],
  ['a lollipop that is the neighbor of the class it is in', printers, '$.views[1].nodes', ([, code]) => {
    code.nodes[1].outside = true
  }],
  ...over.map(([name, list, change, count]) => [name, indexOf(scene, 6), '$.views[1].' + list, (views) => {
    views[0].nodes[0].inside.count = Math.min(30, count)
    views[1] = entry(changed(scene, change))
  }]),
])
  test('the index refuses ' + name, () => {
    value(encodeIndex(structuredClone(original)))
    const input = changed(original, ({ views }) => change(views))
    refused(encodeIndex(input), place)
    refused(decodeIndex(JSON.stringify(input)), place)
  })
