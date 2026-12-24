/** Tables in subgraphs, links between a table and its subgraph, and text that needs more room than usual. */
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { compile } from '@steamfield/relay'
import { layout } from '@steamfield/relay/layout'
import { view as shop } from './er-fixtures.mjs'
import { value } from './fixtures.mjs'
import { clear } from './geometry.mjs'

const words = { one: 'one', maybe: 'one or none', any: 'any number', some: 'at least one' }
const reach = { one: 20, some: 20, maybe: 23, any: 23 }
const link = (from, to, label = 'has', a = 'one', b = 'any') => ({
  id: from + '>' + to, from, to, label, style: 'solid', weight: 'normal', heavy: false,
  ends: { from: a, to: b }, endWords: { from: words[a], to: words[b] },
})
const table = (id, group = null, fields = 0) => ({
  id, label: id, subtitle: '', shape: 'square', kind: 'service', group, inside: null,
  outside: false, status: false, owners: [], details: [], rows: [],
  ...(fields && { sections: [{ kind: 'fields', rows: Array.from({ length: fields }, (_, i) => ({ name: 'f' + i, type: 'int' })) }] }),
})
/** Tables in the order given. Those that name a subgraph share one with that name. */
function store(nodes, edges, direction) {
  const { anyDirection, ...view } = shop
  const ids = [...new Set(nodes.flatMap(({ group }) => group ?? []))]
  const groups = ids.map((id) =>
    ({ id, label: id, inside: null, nodes: nodes.filter(({ group }) => group === id).map((node) => node.id) }))
  return { ...view, ...(direction ? { direction } : { anyDirection: true }), nodes, edges, groups }
}

// What the texts take at least at 12 px, so that a text counts as touching only when it does.
const widths = {
  one: 22, 'one or none': 66, 'one or': 36, none: 28, 'any number': 66, any: 21, number: 44,
  'at least one': 66, 'at least': 42, has: 21, places: 38, 'is for': 32, is: 8, for: 15, 'is paid by': 60, 'is paid': 41, by: 14, belongs: 47, to: 11, 1: 6,
}
const touches = (a, b) => a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h

/** Draws a view, and checks its text against every table, mark, link and other text. */
async function draw(view, width) {
  const g = value(await layout(view, width))
  clear(view, g)
  const texts = [], marks = [], lines = []
  for (const [i, { key, points, label, ends }] of g.routes.entries()) {
    const edge = view.edges[i]
    const add = (at, text) => {
      const written = at.lines ?? [text]
      for (const line of written) assert.ok(widths[line], 'missing width for ' + line)
      const w = Math.max(...written.map((line) => widths[line]))
      const left = at.anchor === 'start' ? 0 : at.anchor === 'end' ? w : w / 2
      texts.push({ key, text, x: at.x - left, y: at.y - 9, w, h: 11 + 15 * (written.length - 1) })
    }
    if (label) add(label, edge.label)
    for (const [side, p, q] of [['from', points[0], points[1]], ['to', points.at(-1), points.at(-2)]]) {
      add(ends[side], edge.endWords[side])
      const [dx, dy, r] = [Math.sign(q.x - p.x), Math.sign(q.y - p.y), reach[edge.ends[side]]]
      marks.push({ key, x: p.x + Math.min(0, dx * r) - (dy && 7), y: p.y + Math.min(0, dy * r) - (dx && 7),
        w: dx ? r : 14, h: dy ? r : 14 })
    }
    for (const [j, b] of points.slice(1).entries()) {
      const a = points[j]
      lines.push({ key, x: Math.min(a.x, b.x), y: Math.min(a.y, b.y), w: Math.abs(a.x - b.x), h: Math.abs(a.y - b.y) })
    }
  }
  for (const [i, { points, key }] of g.routes.entries()) {
    const { from, to } = view.edges[i].ends
    const long = (a, b) => Math.abs(a.x - b.x) + Math.abs(a.y - b.y)
    assert.ok(long(points[0], points[1]) >= reach[from] && long(points.at(-1), points.at(-2)) >= reach[to], key + ' bends in a mark')
  }
  for (const [i, text] of texts.entries()) {
    const name = `"${text.text}" of ${text.key}`
    for (const box of g.boxes) assert.ok(!touches(text, box), name + ' is over ' + box.id)
    for (const mark of marks) assert.ok(!touches(text, mark), name + ' is over a mark of ' + mark.key)
    for (const line of lines) assert.ok(line.key === text.key || !touches(text, line), name + ' is over ' + line.key)
    for (const other of texts.slice(i + 1)) assert.ok(!touches(text, other), `${name} is over "${other.text}" of ${other.key}`)
  }
  for (const text of texts) {
    const { from, to } = view.edges.find(({ id }) => id === text.key)
    const around = g.groups.find(({ id }) => id === from || id === to)
    const inner = view.nodes.find(({ id }) => id === from || id === to)
    if (!around || inner?.group !== around.id) continue
    const isInside = text.x >= around.x && text.x + text.w <= around.x + around.w &&
      text.y >= around.y && text.y + text.h <= around.y + around.h
    assert.ok(isInside, `"${text.text}" of ${text.key} left ${around.id}`)
  }
  return g
}

test('a word beside a phone table stays whole when the page has room for it', async () => {
  const g = await draw(store([table('A'), table('B'), table('C')], [link('A', 'C', 'belongs to')]), 328)
  assert.ok(g.width <= 328)
  assert.deepEqual(g.routes[0].label.lines, ['belongs', 'to'])
})

const ten = Array.from({ length: 10 }, (_, i) => 'T' + i)
for (const [where, group] of [['inside', 'G'], ['outside', null]]) {
  test(`ten tables in a subgraph that one ${where} it links to fit a wide page`, async () => {
    const nodes = [table('Hub', group, 3), ...ten.map((id) => table(id, 'G', 3))]
    const g = await draw(store(nodes, ten.map((id) => link('Hub', id))), 1088)
    assert.ok(g.width <= 1088, 'width ' + g.width)
  })
}

test('a link between a table and its subgraph has room for whole words on a wide page', async () => {
  const nodes = [table('A', 'G', 3), table('B', 'G', 3), table('C')]
  const g = await draw(store(nodes, [link('G', 'A'), link('A', 'B', 'places'), link('B', 'C', 'is for')]), 1088)
  // In one column, as on a phone, these words take two lines.
  assert.deepEqual(g.routes[0].ends.to.lines, ['any number'])
})

test('the text of a link between a table and its subgraph stays inside the subgraph', async () => {
  const nodes = [table('A', 'G', 1), table('B', 'G', 1)]
  await draw(store(nodes, [link('G', 'A', 'has', 'any', 'maybe'), link('A', 'B', 'is for', 'some', 'maybe')], 'LR'), 1088)
})

test('three links to one subgraph have room for their words on a wide page', async () => {
  const nodes = [table('A', 'G', 2), table('B', null, 2), table('C', null, 2), table('D', null, 2)]
  const g = await draw(store(nodes, ['B', 'C', 'D'].map((id) => link('G', id, 'places', 'maybe', 'any'))), 1088)
  assert.ok(new Set(g.boxes.slice(1).map(({ y }) => y)).size === 1, 'the tables stand in one row')
})

test('links between two subgraphs and between their tables have room for their words on a wide page', async () => {
  const links = [link('G', 'H'), link('A', 'B'), { ...link('G', 'H', 'places'), id: 'again' }]
  const g = await draw(store([table('A', 'G', 1), table('B', 'H', 1)], links), 1088)
  assert.deepEqual(g.routes[0].ends.to.lines, ['any number'])
})

test('a table beside another one in its subgraph is linked to it straight down', async () => {
  const g = await draw(store([table('A', 'G', 1), table('B', 'G', 1)], [link('G', 'A', 'is for', 'some', 'some')]), 1088)
  const [{ points }] = g.routes
  assert.ok(points.length === 2 && points[0].x === points[1].x)
})

test('a link back to an earlier subgraph goes straight, and not around the drawing', async () => {
  const nodes = [table('A', 'G', 1), table('B', 'H', 1)]
  const g = await draw(store(nodes, [link('B', 'A')], 'TB'), 1088)
  const [{ points, reads }] = g.routes
  assert.deepEqual([points.length, reads], [2, 'up'])
  assert.ok(points[0].y > points[1].y)
})

test('a wide store with links to its subgraph runs the engine at most five times, the most a page can carry', async () => {
  // Too wide across, because of the chain, and too wide down, because of the ten.
  const chain = ['A', 'B', 'C', 'Hub']
  const nodes = [...chain, ...ten].map((id) => table(id, 'G', 3))
  const links = [link('A', 'B'), link('B', 'C'), link('C', 'Hub'), ...ten.map((id) => link('Hub', id)), link('G', 'A', 'places')]
  assert.equal((await draw(store(nodes, links, 'LR'), 1088)).solves, 5)
})

test('on a phone, a lane inside a subgraph passes before the words at the outline', async () => {
  const nodes = [table('A', 'G'), table('B', 'G', 1), table('C', 'G')]
  await draw(store(nodes, [link('B', 'G', 'places', 'maybe', 'some'), link('A', 'C', 'is for', 'any', 'one')]), 328)
})

test('on a phone, two links between a table and its subgraph keep their words apart', async () => {
  const nodes = [table('A', 'G', 1), table('B', 'G', 1)]
  await draw(store(nodes, [link('B', 'G', 'is paid by', 'maybe', 'one'), link('G', 'B', 'has', 'maybe', 'one')]), 328)
})

/** Words shorter than the marks above them, which a class diagram has as well. */
const short = (edge) => ({ ...edge, endWords: { from: '1', to: '1' } })
for (const [width, edges] of [
  [1088, [link('A', 'G', 'is for', 'some', 'maybe'), link('A', 'A', 'has', 'one', 'any')]],
  [328, [link('B', 'G', 'has', 'any', 'maybe'), link('C', 'A', 'has', 'maybe', 'one'), link('G', 'B', 'is paid by', 'maybe', 'one')]],
]) {
  test('marks wider than their words stay clear at ' + width + ' px', async () => {
    const nodes = [table('A', 'G', 1), table('B', 'G', 1), ...(width === 328 ? [table('C', 'G', 3)] : [])]
    await draw(store(nodes, edges.map(short), width === 1088 ? 'TB' : 'LR'), width)
  })
}

test('two tables share one of two columns', async () => {
  const g = await draw(store([table('A', null, 1), table('B', null, 1), table('C', null, 2)], [link('B', 'C')], 'RL'), 1088)
  assert.equal(new Set(g.boxes.map(({ x }) => x)).size, 2)
})

test('two columns keep their distance when only a link to the third passes between them', async () => {
  const nodes = [10, 3, 14, 8, 7].map((fields, i) => table('T' + i, null, fields))
  await draw(store(nodes, [link('T0', 'T2'), link('T0', 'T0'), link('T4', 'T1'), link('T3', 'T1')], 'TB'), 1088)
})

const wideOf = async (lines) => value(await compile(['erDiagram', ...lines].join('\n'))).layouts.wide
const boxIn = ({ boxes }, id) => boxes.find((box) => box.id === id)
const twice = ['Customer ||--o{ Order : places', 'Order }o..|| Customer : "placed by"']

test('a subgraph keeps its own direction beside a table without links', async () => {
  const drawing = await wideOf(['subgraph Sales', 'direction LR', ...twice, 'end', 'Report'])
  const [customer, order] = ['Customer', 'Order'].map((id) => boxIn(drawing, id))
  assert.ok(customer.x + customer.w < order.x)
  assert.equal(customer.y, order.y)
})

test('five relations with a direction of their own stand above their table', async () => {
  const names = ['Order', 'Address', 'Phone', 'Payment', 'Review']
  const drawing = await wideOf(['direction BT', ...names.map((name) => `Customer ||--o{ ${name} : has`)])
  const { y } = boxIn(drawing, 'Customer')
  for (const name of names) assert.ok(boxIn(drawing, name).y + boxIn(drawing, name).h < y, name)
})

test('three tables that don’t fit across don’t scroll sideways', async () => {
  const drawing = await wideOf(
    ['direction LR', 'subgraph Shop', 'Customer', 'Order', 'end', ...twice, 'Order ||--o{ Payment : has'])
  assert.ok(drawing.width <= 1088)
})

test('the text of a link to an outer subgraph stays off the outline of an inner one', async () => {
  const drawing = await wideOf([
    'direction LR', 'subgraph Shop', 'subgraph Sales', 'Order', 'end', 'Payment', 'end', 'Bank',
    'Order ||--o{ Payment : needs', 'Order ||--o{ Shop : has',
  ])
  const { label } = drawing.routes[1]
  const { x, y, w, h } = drawing.groups.find(({ id }) => id === 'Sales')
  const text = { x: label.x - widths.has / 2, y: label.y - 10, w: widths.has, h: 12 }
  for (const side of [{ x, y, w, h: 0 }, { x, y: y + h, w, h: 0 }, { x, y, w: 0, h }, { x: x + w, y, w: 0, h }])
    assert.equal(touches(text, side), false)
})

test('the words at the end of a link stay off the outline of a subgraph it passes', async () => {
  const drawing = await wideOf(['direction LR', 'subgraph G', 'subgraph H', 'A', 'end', 'end', 'A ||--o{ G : has', 'B ||--o{ A : has'])
  const { x, y, w, h } = drawing.groups.find(({ id }) => id === 'H')
  const { to } = drawing.routes[0].ends
  const w0 = widths['any number']
  const text = { x: to.anchor === 'start' ? to.x : to.x - w0, y: to.y - 10, w: w0, h: 12 }
  for (const side of [{ x, y, w, h: 0 }, { x, y: y + h, w, h: 0 }, { x, y, w: 0, h }, { x: x + w, y, w: 0, h }])
    assert.equal(touches(text, side), false)
})

test('a link from a table to itself is on the right in a subgraph that reads to the left', async () => {
  const { boxes, routes } = await wideOf(['direction LR', 'subgraph G', 'direction RL', 'A ||--o{ A : has', 'end'])
  for (const point of [routes[0].points[0], routes[0].points.at(-1)]) assert.equal(point.x, boxes[0].x + boxes[0].w)
})

test('a subgraph that reads across is drawn the same in a diagram that reads up or down', async () => {
  const group = ['subgraph G', 'direction LR', 'A', 'B', 'C', 'end', 'B ||--|| A : has', 'A ||--|| C : has']
  const [up, down] = [await wideOf(['direction BT', ...group]), await wideOf(['direction TB', ...group])]
  assert.deepEqual(up.boxes, down.boxes)
  assert.ok(boxIn(up, 'A').x + boxIn(up, 'A').w < boxIn(up, 'B').x)
})

const twoGroups = (direction, group = 'subgraph', end = 'end') => [
  ...(direction ? ['direction ' + direction] : []),
  `${group} Sales${end === '}' ? ' {' : ''}`, ...(end === '}' ? ['class Customer', 'class Order'] : ['Customer', 'Order']), end,
  `${group} Depot${end === '}' ? ' {' : ''}`, ...(end === '}' ? ['class Product', 'class Stock'] : ['Product', 'Stock']), end,
]
const across = ({ groups: [a, b] }) => a.x + a.w < b.x || b.x + b.w < a.x
const relations = ['Customer ||--o{ Order : places', 'Order }o--|| Product : "is for"', 'Product ||--o{ Stock : "held as"']

for (const direction of ['', 'LR', 'RL']) {
  test(`linked subgraphs stand side by side on a wide page ${direction && 'that reads ' + direction}`, async () => {
    const scene = value(await compile(['erDiagram', ...twoGroups(direction), ...relations].join('\n')))
    const { wide, compact } = scene.layouts
    clear(scene, wide)
    assert.ok(across(wide) && wide.width <= 1088)
    assert.ok(!across(compact) && compact.width <= 328)
    const [sales, depot] = ['Sales', 'Depot'].map((id) => wide.groups.find((group) => group.id === id))
    assert.equal(sales.x < depot.x, direction !== 'RL')
  })
}

test('linked subgraphs follow a direction that goes down', async () => {
  const wide = await wideOf([...twoGroups('TB'), ...relations])
  assert.ok(!across(wide))
})

test('the words of a link between two subgraphs side by side stay off both outlines', async () => {
  const words = 'is sold and shipped as'
  const { groups, routes } = await wideOf([...twoGroups('LR'), `Order }o--|| Product : "${words}"`])
  const [left, right] = groups.toSorted((a, b) => a.x - b.x)
  // A letter is at least 5 px wide on average.
  const half = (words.length * 5) / 2
  assert.ok(routes[0].label.x - half > left.x + left.w && routes[0].label.x + half < right.x)
})

test('linked namespaces stand side by side on a wide page', async () => {
  const links = ['Customer --> Order : places', 'Order --> Product : contains', 'Stock --> Product : counts']
  const scene = value(await compile(['classDiagram', ...twoGroups('', 'namespace', '}'), ...links].join('\n')))
  clear(scene, scene.layouts.wide)
  assert.ok(across(scene.layouts.wide) && scene.layouts.wide.width <= 1088)
})

test('four linked subgraphs go down the page, because three columns are the most', async () => {
  const names = ['A', 'B', 'C', 'D']
  const wide = await wideOf([...names.flatMap((name) => ['subgraph G' + name, name, 'end']),
    ...names.slice(1).map((name, i) => `${names[i]} ||--o{ ${name} : has`)])
  assert.ok(wide.width <= 1088)
  const [first, ...rest] = names.map((name) => wide.groups.find(({ id }) => id === 'G' + name))
  let above = first
  for (const group of rest) {
    assert.ok(above.y + above.h < group.y)
    above = group
  }
})

test('linked subgraphs stand side by side when a heading is wider than its tables', async () => {
  const title = 'CustomerServicesAndDistributionNetwork'
  const wide = await wideOf([`subgraph ${title}`, 'A', 'B', 'end', 'subgraph H', 'C', 'D', 'end', 'B ||--o{ C : sends'])
  assert.ok(across(wide) && wide.width <= 1088)
  assert.equal(new Set(['A', 'B'].map((id) => boxIn(wide, id).x)).size, 1)
  const { x, w, headingX, headingWidth } = wide.groups.find(({ id }) => id === title)
  assert.ok(headingX + headingWidth < x + w)
})

test('the direction of a subgraph with one table changes nothing', async () => {
  const lines = (direction) => ['subgraph G', 'A', 'end', 'subgraph H', 'B', 'end',
    'subgraph I', ...direction, 'C', 'end', 'A ||--o{ B : is']
  assert.deepEqual(await wideOf(lines(['direction LR'])), await wideOf(lines([])))
})

for (const [direction, axis, order] of [['LR', 'x', ['C', 'D']], ['BT', 'y', ['D', 'C']]]) {
  test(`a subgraph beside two linked ones keeps its own direction, ${direction}`, async () => {
    const wide = await wideOf(['subgraph G', 'A', 'end', 'subgraph H', 'B', 'end',
      'subgraph I', 'direction ' + direction, 'C', 'D', 'end', 'A ||--o{ B : is', 'C ||--|| D : is'])
    const [first, second] = order.map((id) => boxIn(wide, id)[axis])
    assert.ok(first < second)
  })
}
