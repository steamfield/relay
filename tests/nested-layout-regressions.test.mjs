/** Cases found while building the layout of groups in groups, crowded graphs and names that open something. */
import assert from 'node:assert/strict'
import test from 'node:test'
import { layout } from '@steamfield/relay/layout'
import { value } from './fixtures.mjs'
import { clear } from './geometry.mjs'
import { scene } from './nested-fixtures.mjs'
import { view as sequence } from './sequence-fixtures.mjs'

const { nodes: [plainPart], edges: [plainLink] } = scene
const right = (b) => b.x + b.w
const bottom = (b) => b.y + b.h

/** A view from `{ id: group }`, `{ id: parent }` and `[from, to, label]`. Names are the IDs. */
function viewOf(parts, parents, links, direction = 'TB') {
  return {
    path: 'diagram', title: '', summary: '', direction, story: null,
    nodes: Object.entries(parts).map(([id, group]) => ({ ...plainPart, id, label: id, group })),
    groups: Object.entries(parents).map(([id, parent]) => ({
      id, label: id, inside: null, ...(parent && { parent }),
      nodes: Object.keys(parts).filter((part) => parts[part] === id),
    })),
    edges: links.map(([from, to, label = ''], i) => ({ ...plainLink, id: from + '>' + to + '#' + i, from, to, label })),
  }
}

async function draw(view, width) {
  const drawing = value(await layout(view, width))
  const find = (id) => [...drawing.boxes, ...drawing.groups].find((b) => b.id === id)
  return { ...drawing, find }
}

async function refusal(view, width = 1088) {
  const result = await layout(view, width)
  assert.equal(result.ok, false)
  return result.diagnostics.map(({ code, message }) => code + ' ' + message)
}

/** Four hosts with six parts each and 40 links spread over them by two strides. */
function crowded() {
  const parts = Object.fromEntries(Array.from({ length: 24 }, (_, i) => ['p' + i, 'g' + (i % 4)]))
  const links = Array.from({ length: 40 }, (_, i) => ['p' + (i % 24), 'p' + ((i * 7 + 5 + (i % 24)) % 24)])
  return viewOf(parts, { g0: null, g1: null, g2: null, g3: null }, links.filter(([from, to]) => from !== to))
}

for (const width of [1088, 328])
  test('a crowded graph with flat groups is drawn inside its column at ' + width, async () => {
    const view = crowded()
    const drawing = await draw(view, width)
    assert.equal(drawing.width, width)
    clear(view, drawing)
    // An article has room for parts beside each other. A phone gets one column.
    const columns = new Set(drawing.boxes.map(({ x, w }) => x + w / 2)).size
    assert.ok(width === 328 ? columns === 1 : columns > 2)
  })

const cloud = { Cloud: null, Region: 'Cloud', Cluster: 'Region', 'Background work': 'Cluster' }
const platform = (direction) =>
  viewOf(
    {
      Customer: null, Status: null, Shop: 'Cluster', Orders: 'Region',
      Emails: 'Background work', Mailer: 'Background work',
    },
    cloud,
    [['Customer', 'Shop'], ['Status', 'Cluster', 'watches'], ['Shop', 'Orders'], ['Shop', 'Emails'], ['Emails', 'Mailer']],
    direction,
  )

for (const [direction, edge] of [['TB', 'y'], ['BT', 'bottom']])
  test('a link into four levels has room beside a long heading, reading ' + direction, async () => {
    const drawing = await draw(platform(direction), 1088)
    const cluster = drawing.find('Cluster')
    const end = drawing.routes[1].points.at(-1)
    assert.equal(end.y, edge === 'y' ? cluster.y : bottom(cluster))
    // Side by side, so the engine placed it and not the single column.
    const [emails, orders] = [drawing.find('Emails'), drawing.find('Orders')]
    assert.ok(right(orders) < emails.x || right(emails) < orders.x)
  })

test('on a phone an inner group makes room for a link that passes it', async () => {
  const view = viewOf({ A: 'Region', B: 'Data', C: 'Region' }, { Region: null, Data: 'Region' }, [['A', 'C']])
  const { find, routes: [{ points }], groups } = await draw(view, 328)
  assert.equal(points.length, 4)
  const lane = points[1].x
  const data = find('Data')
  assert.ok(lane < data.x || lane > right(data), 'the link runs through Data')
  assert.ok(lane > groups[0].x && lane < right(groups[0]))
})

for (const width of [328, 288])
  test('a link back from an inner group passes a part and still leaves from the outline at ' + width, async () => {
    const view = viewOf({ Shop: 'Cloud', Web: 'Cloud', DB: 'Data' }, { Cloud: null, Data: 'Cloud' }, [
      ['Shop', 'Web'], ['Web', 'Data'], ['Data', 'Shop'],
    ])
    const { find, routes } = await draw(view, width)
    const [start] = routes[2].points
    const data = find('Data')
    assert.equal(start.y, data.y)
    assert.ok(start.x > data.x && start.x < right(data))
  })

test('text on a link to the group around a part has room beside it at every width', async () => {
  const links = [['API', 'Cloud', 'reports to'], ['Web', 'Shop']]
  const view = viewOf({ API: 'Shop', Web: 'Shop' }, { Cloud: null, Shop: 'Cloud' }, links)
  for (const width of [288, 328, 1088]) {
    const { routes, find } = await draw(view, width)
    assert.ok(routes[0].label, 'no text at ' + width)
    const end = routes[0].points.at(-1)
    const group = find('Cloud')
    assert.ok([group.x, right(group)].includes(end.x) || [group.y, bottom(group)].includes(end.y))
  }
})

test('text on a link to the group around a part leaves the other parts beside it', async () => {
  const links = [['A', 'B'], ['A', 'Shop', 'reports to\nthe whole team']]
  const { find, routes } = await draw(viewOf({ A: 'Shop', B: 'Shop' }, { Shop: null }, links, 'LR'), 1088)
  assert.ok(right(find('A')) < find('B').x)
  assert.equal(routes[1].points.at(-1).y, bottom(find('Shop')))
  assert.ok(routes[1].label)
})

test('a link to the group around a part takes the short way when a long heading makes the group wide', async () => {
  const view = viewOf({ A: 'g' }, { Cloud: null, g: 'Cloud' }, [['A', 'g']])
  view.groups[1].label = 'Everything the order team runs'
  const { find, routes: [{ points }] } = await draw(view, 1088)
  assert.ok(right(find('g')) - right(find('A')) > 24)
  assert.deepEqual(points.map(({ y }) => y), [bottom(find('A')), bottom(find('g'))])
})

for (const [direction, own, before, after] of [
  ['BT', 'TB', 'A', 'B'],
  ['RL', 'LR', 'A', 'B'],
  ['LR', 'BT', 'B', 'A'],
])
  test(`a group that reads ${own} keeps to it in a drawing that reads ${direction}`, async () => {
    const view = viewOf({ Web: null, A: 'g', B: 'g' }, { g: null }, [['A', 'B'], ['Web', 'g']], direction)
    view.groups[0].direction = own
    const { find } = await draw(view, 1088)
    const [first, second] = [find(before), find(after)]
    assert.ok(own === 'LR' ? right(first) < second.x : bottom(first) < second.y)
  })

test('a group with a direction follows the view once a link crosses its edge', async () => {
  const view = viewOf({ Web: null, A: 'g', B: 'g' }, { g: null }, [['A', 'B'], ['Web', 'A'], ['Web', 'g']], 'LR')
  view.groups[0].direction = 'TB'
  const { find } = await draw(view, 1088)
  assert.ok(right(find('A')) < find('B').x)
})

test('a heading wider than a phone is refused there and drawn on a wide page', async () => {
  const view = viewOf({ A: 'g' }, { Cloud: null, g: 'Cloud' }, [])
  view.groups[1].label = 'Everything the order team runs in the second region'
  assert.deepEqual(await refusal(view, 288), [
    'E_LAYOUT A link would cross the Everything the order team runs in the second region heading.',
  ])
  const { groups: [, group] } = await draw(view, 1088)
  assert.ok(group.headingX + group.headingWidth <= right(group))
})

const change = (edit) => {
  const view = viewOf({ A: 'g', B: 'h' }, { g: null, h: 'g' }, [['A', 'B']])
  edit(view)
  return view
}
for (const [what, view, noun] of [
  ['a group in one that is not there', change(({ groups }) => (groups[1].parent = 'x')), 'group'],
  ['groups inside each other', change(({ groups }) => (groups[0].parent = 'h')), 'group'],
  ['five levels', viewOf({ A: 'e' }, { a: null, b: 'a', c: 'b', d: 'c', e: 'd' }, []), 'group'],
  ['a group with nothing at any level', viewOf({ A: 'g' }, { g: null, h: null, i: 'h' }, []), 'group'],
  ['an unknown direction', change(({ groups }) => (groups[1].direction = 'XX')), 'group'],
  ['a link from a group to itself', viewOf({ A: 'g' }, { g: null }, [['g', 'g']]), 'edge'],
])
  test('layout refuses ' + what, async () => {
    assert.deepEqual(await refusal(view), [`E_LAYOUT Invalid ${noun} for layout.`])
  })

/** Participants with a count of what each opens, or null. */
function conversation(counts, box) {
  const nodes = counts.map((count, i) => ({
    ...sequence.nodes[0], id: 'p' + i, label: 'Shop', group: box && !i ? 'box' : null,
    inside: count && { type: 'sequence', count },
  }))
  const edges = [{ ...sequence.edges[0], id: 'm', from: 'p0', to: 'p0', label: 'Hi' }]
  const groups = box ? [{ id: 'box', label: box, nodes: ['p0'], inside: { type: 'flowchart', count: 3 } }] : []
  return { ...sequence, nodes, edges, groups, sequence: { items: [{ type: 'message', key: 'm' }] } }
}

test('names on a phone all grow by a line when one of them opens something', async () => {
  const sizes = async (counts) => (await draw(conversation(counts), 328)).boxes.map(({ h, titleY }) => [h, titleY])
  assert.deepEqual(await sizes([null, null]), [[46, 28], [46, 28]])
  // The one that opens keeps its name above the new line. The other stays in the middle.
  assert.deepEqual(await sizes([6, null]), [[64, 28], [64, 37]])
})

for (const count of [1, 2, 3, 4, 5, 6])
  test(`"60 messages" fits in small names that stay apart, with ${count} of them`, async () => {
    const { boxes, width } = await draw(conversation(Array(count).fill(60)), 328)
    assert.equal(width, count < 5 ? 328 : (108 + 16) * count)
    for (const [i, box] of boxes.entries()) {
      // The words are 97 px in the widest system font.
      assert.ok(box.w >= 107 && box.x >= 0 && right(box) <= width)
      for (const other of boxes.slice(i + 1)) assert.ok(right(box) < other.x || bottom(box) < other.y || bottom(other) < box.y)
    }
  })

test('twelve names have room for what they open on a wide drawing', async () => {
  const { boxes } = await draw(conversation(Array(12).fill(60)), 1088)
  // About 94 px of words, and 56 for the space around them and the arrow, less the 10 names can do without.
  for (const { w } of boxes) assert.ok(w >= 140)
})

test('the heading of a box includes what it opens when it is measured against the frame', async () => {
  const heading = async (box) => (await draw(conversation([null, null, null], box), 328)).groups[0]
  assert.equal((await heading('Shop')).listed, true)
  const closed = conversation([null, null, null], 'Shop')
  closed.groups[0].inside = null
  assert.equal((await draw(closed, 328)).groups[0].listed, undefined)
})

test('a flat group with its own direction is laid out that way', async () => {
  const view = viewOf({ a: 'g', b: 'g', c: null }, { g: null }, [['a', 'b']], 'LR')
  view.groups[0].direction = 'TB'
  const { find } = await draw(view, 1088)
  assert.ok(find('b').y >= bottom(find('a')))
})

for (const shape of ['circle', 'ring', 'pill', 'hexagon', 'stacked'])
  test(`a ${shape} part has room for "1 message"`, async () => {
    const inside = { type: 'sequence', count: 1 }
    const graph = viewOf({ p: null }, {}, [])
    Object.assign(graph.nodes[0], { shape, inside })
    for (const width of [1088, 328]) await draw(graph, width)
  })

test('a stacked participant keeps room for what it opens when names get smaller', async () => {
  const others = ['x', 'y', 'z'].map((id) => ({ ...sequence.nodes[0], id, label: id, inside: null }))
  const p = { ...others[0], id: 'p', label: 'p', shape: 'stacked', inside: { type: 'sequence', count: 1 } }
  const edges = others.map(({ id }) => ({ ...sequence.edges[0], id: 'p>' + id, from: 'p', to: id, label: 'Hello' }))
  const items = edges.map(({ id }) => ({ type: 'message', key: id }))
  const view = { ...sequence, nodes: [p, ...others], groups: [], edges, sequence: { items }, story: null }
  await draw(view, 500)
})

test('text on a link keeps off the outlines of the groups it enters', async () => {
  const view = viewOf(
    { customer: null, shop: 'cluster', emails: 'background', mailer: 'background', orders: 'europe',
      backups: 'cloud', status: null },
    { cloud: null, europe: 'cloud', cluster: 'europe', background: 'cluster' },
    [['customer', 'shop'], ['emails', 'mailer'], ['shop', 'emails'], ['shop', 'orders'], ['orders', 'backups'],
      ['status', 'cluster', 'watches']],
    'LR',
  )
  const { groups, routes } = await draw(view, 328)
  const { label } = routes.at(-1)
  for (const line of groups.flatMap((group) => [group.y, bottom(group)]))
    assert.ok(label.y + 4 < line || label.y - 12 > line, `${line} runs through text at ${label.y}`)
})

test('a short graph stays left to right when a link leaves its group', async () => {
  const parts = { orders: null, pay: 'money', ledger: 'money', mail: null }
  const { find } = await draw(
    viewOf(parts, { money: null }, [['orders', 'pay'], ['pay', 'ledger'], ['pay', 'mail']], 'LR'),
    900,
  )
  assert.ok(right(find('orders')) < find('pay').x && right(find('pay')) < find('ledger').x)
  assert.ok(right(find('money')) < find('mail').x)
})
