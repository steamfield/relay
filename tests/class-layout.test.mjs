/** Classes, notes, lollipops and namespaces, before rendering. er-layout.test.mjs has what tables share. */
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { test } from 'node:test'
import { compile } from '@steamfield/relay'
import { layout } from '@steamfield/relay/layout'
import { phone, view as order } from './class-fixtures.mjs'
import { value } from './fixtures.mjs'
import { clear } from './geometry.mjs'

const { sections: _, ...bare } = order.nodes[0]
const rows = (word, count) => Array.from({ length: count }, (_, i) => ({ name: word + i }))
const klass = (id, fields = [], methods = [], more) => {
  const sections = [{ kind: 'fields', rows: fields }, { kind: 'methods', rows: methods }]
    .filter((s) => s.rows.length)
  return { ...bare, id, label: id, ...(sections.length && { sections }), ...more }
}
const classes = (length) => Array.from({ length }, (_, i) => klass('C' + i, rows('field', 2), rows('go', 1)))
const note = (number, attached, label = 'Keep this small') =>
  ({ ...bare, id: 'note ' + number, label, shape: 'note', ...(attached && { attached }) })
const lollipop = (number, label = 'Port') => ({ ...bare, id: 'interface ' + number, label, shape: 'round' })
const link = (from, to, label = 'knows about', end = 'open', endWords, style = 'solid') => ({
  ...order.edges[0], id: from + '>' + to, from, to, label, style, ends: { from: 'none', to: end }, endWords,
})
/** Leaves out what isn't there, as the reader does, and numbers links between the same two. */
function graph(nodes, edges = [], groups = [], direction) {
  const seen = new Map()
  const linked = edges.map(({ endWords, ...edge }) => {
    const count = (seen.get(edge.id) ?? 0) + 1
    seen.set(edge.id, count)
    return { ...edge, id: edge.id + (count > 1 ? '#' + count : ''), ...(endWords && { endWords }) }
  })
  return {
    ...order, edges: linked, groups, ...(direction ? { direction } : { anyDirection: true }),
    nodes: nodes.map((n) => ({ ...n, group: groups.find((g) => g.nodes.includes(n.id))?.id ?? null })),
  }
}
const space = (id, nodes, parent) =>
  ({ id, label: id.split('.').at(-1), nodes, inside: null, ...(parent && { parent }) })
const right = (b) => b.x + b.w
const bottom = (b) => b.y + b.h
const box = (g, id) => g.boxes.find((b) => b.id === id)
const apart = (a, b) => right(a) < b.x || right(b) < a.x || bottom(a) < b.y || bottom(b) < a.y
const inColumn = (a, b) => a.x < right(b) && b.x < right(a)

// System font envelope at 12 px. Every line a text can wrap to is a sum of these and its spaces.
const semibold = {
  ' ': 4.2, a: 8.1, kind: 29.3, of: 13.5, acts: 28.1, as: 15.3, is: 11.3, part: 28.4, belongs: 53.4,
  to: 14, knows: 43.1, about: 39.3, uses: 31, linked: 41.5, related: 48.8, places: 43.2,
}
const regular = {
  ' ': 3.9, one: 22.4, any: 22.1, number: 46.9, at: 12.1, least: 29.1, many: 33.8, '2..5': 23,
}
function area(id, at, text, face) {
  const lines = at.lines ?? [text]
  assert.equal(lines.join(' '), text, id + ' lost or broke a word')
  const w = Math.max(...lines.map((line) => {
    const words = line.split(' ')
    for (const word of words) assert.ok(face[word], 'missing width for ' + word)
    return words.reduce((sum, word) => sum + face[word], face[' '] * (words.length - 1))
  }))
  const offset = at.anchor === 'start' ? 0 : at.anchor === 'end' ? w : w / 2
  return { id, x: at.x - offset, y: at.y - 12, w, h: 16 + 15 * (lines.length - 1) }
}

/** How far a mark goes along its link, and how wide it is across it. */
const marks = {
  none: [0, 0], open: [8, 10], triangle: [13, 15], diamond: [20, 12], 'hollow-diamond': [20, 12],
}

function checkLinks(view, g) {
  const areas = []
  for (const [i, { key, points, ends, label, reads }] of g.routes.entries()) {
    const edge = view.edges[i]
    assert.equal(reads, undefined, key + ' has an arrow beside its text')
    assert.deepEqual(Object.keys(ends ?? {}).sort(), Object.keys(edge.endWords ?? {}).sort(), key)
    for (const [side, p, q] of [['from', points[0], points[1]], ['to', points.at(-1), points.at(-2)]]) {
      if (ends?.[side]) areas.push(area(key + ' ' + side, ends[side], edge.endWords[side], regular))
      const [length, across] = marks[edge.ends[side]]
      if (!length) continue
      const dx = Math.sign(q.x - p.x), dy = Math.sign(q.y - p.y)
      assert.ok(Math.abs(q.x - p.x) + Math.abs(q.y - p.y) >= length, key + ' bends inside its mark')
      areas.push({ id: key, onLink: true, x: p.x + Math.min(0, dx * length) - (dy ? across / 2 : 0),
        y: p.y + Math.min(0, dy * length) - (dx ? across / 2 : 0),
        w: dx ? length : across, h: dy ? length : across })
    }
    if (label) areas.push({ ...area(key, label, edge.label, semibold), onLink: true })
  }
  for (const t of areas)
    assert.ok(t.x >= 0 && t.y >= 0 && right(t) <= g.width && bottom(t) <= g.height, t.id + ' clipped')
  clear(view, g, areas)
}

/** Every member is drawn or counted, from the top down, and the class goes past all of them. */
function checkMembers(view, g) {
  for (const { id, sections = [], label, shape } of view.nodes) {
    const b = box(g, id)
    assert.equal(b.lines.join(' '), label, id + ' lost words')
    if (shape === 'note') assert.ok(b.h >= 12 * b.lines.length, id + ' is too low for its lines')
    assert.equal(b.sections?.length ?? 0, sections.length, id)
    let last = b.titleY
    for (const [i, { kind }] of sections.entries()) {
      const { plate, rows, more } = b.sections[i]
      assert.equal(rows.length + (more?.count ?? 0), sections[i].rows.length, id + ' hides ' + kind)
      assert.equal(!!plate, kind === 'methods')
      if (plate) assert.ok(plate.y > last && bottom(plate) + 6 <= b.h, id + ' does not hold its plate')
      for (const { y } of [...rows, ...(more ? [more] : [])]) {
        assert.ok(y >= last + 22, id + ' has crowded rows')
        last = y
      }
      assert.ok(last < (plate ? bottom(plate) : b.h))
    }
  }
}

/** Nothing but its own members is in a namespace, and two of them touch only when one holds the other. */
function checkNamespaces(view, g) {
  const parents = new Map(view.groups.map(({ id, parent }) => [id, parent]))
  const holds = (outer, id) => id === outer || (parents.has(id) && holds(outer, parents.get(id)))
  for (const outer of g.groups) {
    for (const { id, group } of view.nodes)
      if (!group || !holds(outer.id, group)) assert.ok(apart(box(g, id), outer), id + ' is in ' + outer.id)
    for (const inner of g.groups) {
      if (inner === outer || holds(inner.id, outer.id)) continue
      const isInside = inner.x > outer.x && inner.y > outer.headingY && right(inner) < right(outer) &&
        bottom(inner) < bottom(outer)
      assert.ok(holds(outer.id, inner.id) ? isInside : apart(inner, outer), inner.id + ' and ' + outer.id)
    }
  }
}

function checked(view, g) {
  checkLinks(view, g)
  checkMembers(view, g)
  checkNamespaces(view, g)
  return g
}
const draw = async (view, width = 1088) => checked(view, value(await layout(view, width)))

test('without fields the plate starts right under the name, and with a subtitle 18 px lower', async () => {
  const methods = rows('go', 2)
  for (const [subtitle, plate, first, h] of [['', 37, 57, 96], ['interface', 55, 75, 114]]) {
    const [b] = (await draw(graph([klass('A', [], methods, { subtitle })]))).boxes
    const drawn = [{ y: first, lines: ['go0'] }, { y: first + 22, lines: ['go1'] }]
    assert.deepEqual([b.h, b.sections], [h, [{ plate: { y: plate, h: 53 }, rows: drawn }]])
  }
})

// Members written: fields, then methods. Then for each: rows drawn, first baseline, baseline of “more”, how
// many more. Then the plate's top and height, and the height of the class.
for (const [what, [fieldCount, methodCount], fields, methods, plate, h] of [
  ['ten members are all drawn', [7, 3], [7, 53], [3, 217], [197, 75], 278],
  ['an eighth field gives way to three methods', [8, 3], [7, 53, 207, 1], [3, 239], [219, 75], 300],
  ['two methods leave eight rows for fields', [12, 2], [8, 53, 229, 4], [2, 261], [241, 53], 300],
  ['methods take the rows that four fields leave', [4, 10], [4, 53], [6, 151, 283, 4], [131, 163], 300],
  ['both sections say what they leave out', [8, 8], [7, 53, 207, 1], [3, 239, 305, 5], [219, 97], 322],
  ['forty methods say “30 more” on the plate', [0, 40], undefined, [10, 57, 277, 30], [37, 251], 294],
])
  test(what, async () => {
    const view = graph([klass('A', rows('field', fieldCount), rows('go', methodCount))])
    const [b] = (await draw(view)).boxes
    const section = (word, [count, first, y, hidden]) => ({
      rows: Array.from({ length: count }, (_, i) => ({ y: first + 22 * i, lines: [word + i] })),
      ...(hidden && { more: { y, count: hidden } }),
    })
    assert.deepEqual(b.sections, [
      ...(fields ? [section('field', fields)] : []),
      { plate: { y: plate[0], h: plate[1] }, ...section('go', methods) },
    ])
    assert.equal(b.h, h)
  })

// At 13 px the name takes 142 px and the type 38, with 12 between them and 14 at the right. That is 220 px
// from 14, and 235 from 29.
const long = { name: 'W'.repeat(11), type: 'string' }
const mark = { visibility: 'private' }
for (const [what, method, isBelow] of [
  ['stays beside a long method without marks', [long, { name: 'go' }], false],
  ['goes below a long method with a mark', [{ ...long, ...mark }, { name: 'go' }], true],
  ['goes below when only another method has a mark', [long, { name: 'go', ...mark }], true],
])
  test('a type ' + what, async () => {
    const [b] = (await draw(graph([klass('A', [], method)]), 328)).boxes
    const first = { y: 57, lines: [long.name], type: ['string'], ...(isBelow && { typeY: 79 }) }
    assert.deepEqual([b.w, b.h, b.sections], isBelow
      ? [230, 118, [{ plate: { y: 37, h: 75 }, rows: [first, { y: 101, lines: ['go'] }] }]]
      : [230, 96, [{ plate: { y: 37, h: 53 }, rows: [first, { y: 79, lines: ['go'] }] }]])
  })

test('a visibility mark makes a class 15 px wider where there is room', async () => {
  const wide = { ...long, name: 'W'.repeat(12) }
  const [plain] = (await draw(graph([klass('A', [], [wide])]))).boxes
  const [marked] = (await draw(graph([klass('A', [], [{ ...wide, ...mark }])]))).boxes
  assert.equal(marked.w - plain.w, 15)
  assert.equal(marked.sections[0].rows[0].typeY, undefined)
})

test('the order code stacks on a phone, 80 px apart where a link has no words at its ends', async () => {
  const g = await draw({ ...order, anyDirection: true }, 328)
  assert.equal(g.width, 302)
  // The members' places in the mock follow from the rules. The gaps are 80 everywhere there.
  assert.deepEqual(g.boxes.map((b) => [b.id, b.x, b.w, b.h, b.sections]),
    phone.boxes.map((b) => [b.id, 4, 230, b.h, b.sections]))
  assert.deepEqual(g.boxes.slice(1).map((b, i) => b.y - bottom(g.boxes[i])), [88, 80, 80, 88, 80])
})

test('on a phone words at one end take the higher gap, and classes without a link stand closer', async () => {
  const nodes = classes(4)
  const g = await draw(graph(nodes, [
    link('C0', 'C1', 'places', 'open', { to: '2..5' }), link('C2', 'C1', 'uses', 'open', undefined, 'dotted'),
  ]), 328)
  const gaps = nodes.slice(1).map(({ id }, i) => box(g, id).y - bottom(box(g, nodes[i].id)))
  assert.deepEqual(gaps, [88, 80, 40])
})

test('a link’s text is placed the same whether Relay or the author wrote it', async () => {
  const written = { ...order, anyDirection: true, edges: order.edges.map(({ relation, ...edge }) => edge) }
  for (const width of [1088, 328])
    assert.deepEqual(await draw(written, width), await draw({ ...order, anyDirection: true }, width))
})

for (const [direction, isAhead] of [
  ['RL', (a, b) => right(b) < a.x], ['BT', (a, b) => bottom(b) < a.y],
])
  test('text on a link that runs ' + direction + ' gets no arrow', async () => {
    const g = await draw(graph(classes(2), [link('C0', 'C1')], [], direction))
    assert.ok(isAhead(box(g, 'C0'), box(g, 'C1')))
  })

test('a link with a mark at both ends and no text has nothing else on it', async () => {
  const edge = { ...link('C0', 'C1', '', 'triangle'), ends: { from: 'diamond', to: 'triangle' } }
  for (const width of [1088, 328]) {
    const [{ label, ends }] = (await draw(graph(classes(2), [edge]), width)).routes
    assert.deepEqual([label, ends], [null, undefined])
  }
})

const relations = [
  ['is a kind of', 'triangle'], ['acts as', 'triangle', 'dotted'], ['is part of', 'diamond'],
  ['belongs to', 'hollow-diamond'], ['knows about', 'open'], ['uses', 'open', 'dotted'],
  ['is linked to', 'none'], ['is related to', 'none', 'dotted'],
]
for (const width of [1088, 328]) {
  test('eight relations between two classes keep their marks and words apart at ' + width, async () => {
    const edges = relations.map(([label, end, style], i) => {
      const [from, to] = i % 2 ? ['C1', 'C0'] : ['C0', 'C1']
      return link(from, to, label, end, undefined, style)
    })
    assert.equal((await draw(graph(classes(2), edges), width)).routes.length, 8)
  })

  test('two lollipops with one name are two small parts without members at ' + width, async () => {
    const view = graph([...classes(2), lollipop(1), lollipop(2)], [
      link('interface 1', 'C0', 'is linked to', 'none'), link('C1', 'interface 2', 'is linked to', 'none'),
      link('C0', 'C1'),
    ])
    const g = await draw(view, width)
    for (const id of ['interface 1', 'interface 2']) {
      const { w, h, lines, sections } = box(g, id)
      assert.deepEqual([w, h, lines, sections], [84, 48, ['Port'], undefined])
    }
  })

  test('ten notes on one class all stay at it, the first one nearest, at ' + width, async () => {
    const notes = Array.from({ length: 10 }, (_, i) => note(i + 1, 'C1'))
    const g = await draw(graph([...classes(2), ...notes], [link('C0', 'C1')], [], 'LR'), width)
    const part = box(g, 'C1')
    const placed = notes.map(({ id }) => box(g, id))
    for (const [i, b] of placed.entries()) {
      assert.ok(inColumn(b, part), b.id + ' is off to one side')
      const nearer = i ? placed[i - 1] : part
      assert.ok(width === 328 ? bottom(nearer) < b.y : bottom(b) < nearer.y, b.id + ' is out of order')
    }
  })

  test('namespaces with interleaved classes stay in one piece, and links go down, at ' + width, async () => {
    const inside = [['C0', 'C2'], ['C2', 'C4'], ['C1', 'C3'], ['C3', 'C5']]
    const view = graph(classes(6), [...inside, ['C0', 'C3']].map(([a, b]) => link(a, b)),
      [space('Shop', ['C0', 'C2', 'C4']), space('Bank', ['C1', 'C3', 'C5'])])
    const g = await draw(view, width)
    for (const [a, b] of inside)
      assert.ok(bottom(box(g, a)) < box(g, b).y, b + ' is not below ' + a)
  })

  test('a namespace four deep keeps classes 230 px wide and fits at ' + width, async () => {
    const names = ['Shop', 'Shop.Orders', 'Shop.Orders.Lines', 'Shop.Orders.Lines.Old']
    const nodes = classes(5)
    const view = graph([...nodes, note(1, 'C3')], nodes.slice(1).map(({ id }, i) => link(nodes[i].id, id)),
      names.map((id, i) => space(id, i === 3 ? ['C3', 'note 1'] : ['C' + i], names[i - 1])))
    const g = await draw(view, width)
    assert.ok(g.width <= width)
    for (const { id } of nodes) assert.equal(box(g, id).w, 230)
  })
}

for (const [direction, width, distance] of [
  ['LR', 1088, (part, sheet) => inColumn(part, sheet) && part.y - bottom(sheet)],
  ['TB', 1088, (part, sheet) => sheet.y < bottom(part) && part.y < bottom(sheet) &&
    sheet.x - right(part)],
  // A class leaves no room beside it on a phone.
  ['LR', 328, (part, sheet) => inColumn(part, sheet) && sheet.y - bottom(part)],
])
  test(`a note is next to its class with ${direction} at ${width}`, async () => {
    const g = await draw(graph([...classes(2), note(1, 'C1')], [link('C0', 'C1')], [], direction), width)
    assert.equal(distance(box(g, 'C1'), box(g, 'note 1')), width === 328 ? 16 : 24)
  })

test('a note without a direction is 24 px from its class, clear of the words on its links', async () => {
  const nodes = classes(3)
  const g = await draw(graph([...nodes, note(1, 'C1')], [
    link('C0', 'C1', 'places', 'open', { from: 'one', to: 'any number' }),
    link('C1', 'C2', 'places', 'open', { from: 'one', to: 'any number' }),
  ]))
  const part = box(g, 'C1'), sheet = box(g, 'note 1')
  const across = Math.max(part.x - right(sheet), sheet.x - right(part))
  const down = Math.max(part.y - bottom(sheet), sheet.y - bottom(part))
  assert.equal(Math.max(across, down), 24)
})

test('a phone keeps a note clear of the words on the link below its class', async () => {
  const g = await draw(graph([...classes(2), note(1, 'C0')], [
    link('C0', 'C1', 'is part of', 'diamond', { from: 'at least one', to: 'one' }),
  ]), 328)
  assert.ok(box(g, 'note 1').y > bottom(box(g, 'C0')) && bottom(box(g, 'note 1')) < box(g, 'C1').y)
})

test('free notes come after the classes and lollipops on a phone, in the order written', async () => {
  const view = graph([note(1), klass('A', rows('field', 1)), note(2), klass('B'), lollipop(1)],
    [link('A', 'B'), link('interface 1', 'B', 'is linked to', 'none')])
  const g = await draw(view, 328)
  const [first, second] = [box(g, 'note 1'), box(g, 'note 2')]
  for (const id of ['A', 'B', 'interface 1'])
    assert.ok(bottom(box(g, id)) < first.y, id + ' is below a free note')
  assert.ok(bottom(first) < second.y)
})

test('ten classes that all extend one in their namespace stand at most four side by side', async () => {
  const nodes = classes(11)
  const edges = nodes.slice(1).map(({ id }) => link(id, 'C0', 'is a kind of', 'triangle'))
  const g = await draw(graph(nodes, edges, [space('Shop', nodes.map(({ id }) => id))]))
  for (const b of g.boxes) {
    const beside = g.boxes.filter((other) => other.y <= b.y && bottom(other) > b.y)
    assert.ok(beside.length <= 4, beside.length + ' classes side by side')
  }
})

const extras = (notes) => [
  ...Array.from({ length: notes }, (_, i) => note(i + 1)),
  ...Array.from({ length: 10 }, (_, i) => lollipop(i + 1)),
]
for (const [what, most, nodes] of [
  ['31 classes', classes(30), classes(31)],
  ['21 notes and lollipops', [...classes(1), ...extras(10)], [...classes(1), ...extras(11)]],
  ['41 fields and methods together', [klass('A', rows('field', 25), rows('go', 15))],
    [klass('A', rows('field', 25), rows('go', 16))]],
])
  test('class layout draws one less than ' + what + ', and refuses those', async () => {
    await draw(graph(most))
    const result = await layout(graph(nodes), 1088)
    assert.equal(result.ok, false)
    assert.equal(result.diagnostics[0].code, 'E_LAYOUT')
    assert.match(result.diagnostics[0].message, /^Invalid /)
  })

/** One tree goes to the fourth level, the deepest a reader can write, and the other gives it a neighbor. */
const paths = ['Shop', 'Shop.Orders', 'Shop.Orders.Lines', 'Shop.Orders.Lines.Old', 'Bank', 'Bank.Cards']

function randomGraph(seed) {
  let state = Math.imul(seed, 0x9e3779b1)
  function pick(n) {
    state = (Math.imul(1664525, state) + 1013904223) >>> 0
    return Math.floor(state * n / 2 ** 32)
  }
  // The last two are as large as the limits allow, one with namespaces and one without.
  const isLargest = seed > 48
  // From the fewest that can have a link to the limit.
  const count = isLargest ? 30 : 2 + pick(29)
  // From none to the limit for notes and lollipops together.
  const extras = isLargest ? 20 : pick(21)
  // Up to twelve of each, so that either can be missing, both can fit in ten rows, or both can be cut.
  const parts = Array.from({ length: count }, (_, i) =>
    klass('C' + i, rows('field', pick(13)), rows('go', pick(13)), { subtitle: pick(4) ? '' : 'interface' }))
  // Every other graph has namespaces, because those are arranged in another way. One class in seven is
  // outside them, and would show up in one it doesn't belong to.
  const places = new Map(parts.map(({ id }) => [id, seed % 2 ? undefined : paths[pick(7)]]))
  const edges = []
  for (let i = 1; i <= extras; i++) {
    const { id } = parts[pick(count)]
    // Half are attached, the kind that takes room at a class. The rest are free notes and lollipops.
    const kind = ['attached', 'attached', 'free', 'lollipop'][pick(4)]
    const extra = kind === 'lollipop' ? lollipop(i) : note(i, kind === 'attached' ? id : undefined)
    parts.push(extra)
    if (kind === 'attached') places.set(extra.id, places.get(id))
    if (kind === 'lollipop') edges.push(link(extra.id, id, 'is linked to', 'none'))
  }
  // Up to two links for each class, lollipops included, which is 60 for 30 classes. A class can link to
  // itself, and two classes to each other more than once.
  const total = isLargest ? 60 : Math.max(edges.length, count + pick(count + 1))
  const numbers = ['one', 'any number', 'at least one', '2..5', 'many']
  while (edges.length < total) {
    const [label, end, style] = [...relations, ['places', 'open']][pick(9)]
    // One link in three has numbers, about as in the order code.
    const words = pick(3) ? undefined : { from: numbers[pick(5)], to: numbers[pick(5)] }
    edges.push(link('C' + pick(count), 'C' + pick(count), label, end, words, style))
  }
  const isUsed = (path) => [...places.values()].some((at) => at === path || at?.startsWith(path + '.'))
  const membersOf = (path) => [...places.keys()].filter((id) => places.get(id) === path)
  const parentOf = (path) => path.split('.').slice(0, -1).join('.')
  const groups = paths.filter(isUsed).map((path) => space(path, membersOf(path), parentOf(path)))
  return graph(parts, edges, groups)
}

for (let seed = 1; seed <= 50; seed++) {
  const view = randomGraph(seed)
  const size = [view.nodes.length, view.edges.length, view.groups.length]
  test('parts, links and namespaces stay clear at both widths: ' + size.join(', ') + ', seed ' + seed,
    async () => {
      await draw(view)
      await draw(view, 328)
    })
}

// Needs the reading lane. Only parts and links are checked, because these texts have no measured widths here.
test('each of Mermaid’s 36 documentation examples draws at both widths without a touch', async () => {
  const page = readFileSync(new URL('./mermaid/class-docs.md', import.meta.url), 'utf8')
  const examples = [...page.matchAll(/^```mermaid\n([\s\S]*?)^```$/gm)]
  const failed = []
  for (const [i, [, source]] of examples.entries()) {
    try {
      const scene = value(await compile(source))
      for (const drawn of [scene.layouts.wide, scene.layouts.compact]) clear(scene, drawn)
    } catch (error) {
      failed.push([i + 1, error.message])
    }
  }
  assert.deepEqual([examples.length, failed], [36, []])
})
