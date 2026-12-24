/** Checks class links, method plates and the scope of a lollipop in a published diagram. */
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { decodeIndex, encodeIndex, validateScene } from '@steamfield/relay/payload'
import { scene } from './class-fixtures.mjs'
import { value } from './fixtures.mjs'

function refused(result, location) {
  assert.equal(result.ok, false)
  assert.deepEqual(result.diagnostics.map((d) => [d.code, d.location]), [['E_PAYLOAD', location]])
}

test('a link to a lollipop has no mark at that end, and still needs a label', () => {
  const input = structuredClone(scene)
  const node = input.nodes[5]
  node.shape = 'round'
  delete node.sections
  const edge = input.edges[5]
  edge.ends.to = 'none'
  edge.label = 'is linked to'
  for (const layout of Object.values(input.layouts)) delete layout.boxes[5].sections
  assert.deepEqual(value(validateScene(input)), input)

  const marked = structuredClone(input)
  Object.assign(marked.edges[5], { ends: { from: 'open', to: 'none' }, label: 'knows about' })
  refused(validateScene(marked), '$.edges[5].ends.from')

  delete edge.relation
  edge.label = ''
  for (const layout of Object.values(input.layouts)) layout.routes[5].label = null
  refused(validateScene(input), '$.edges[5].label')
})

test('a class link without numbers omits the words and positions even when both drawings agree', () => {
  const input = structuredClone(scene)
  input.edges[1].endWords = {}
  for (const layout of Object.values(input.layouts)) layout.routes[1].ends = {}
  refused(validateScene(input), '$.edges[1].endWords')
})

test('the plate of a class with only methods starts below its subtitle', () => {
  const input = structuredClone(scene)
  input.layouts.compact.boxes[2].sections[0].plate = { y: 40, h: 68 }
  refused(validateScene(input), '$.layouts.compact.boxes[2].sections[0].plate')
})

test('a class can be borrowed from an earlier diagram, but a lollipop is local to its link', () => {
  const part = (id, fields) => ({ id, inside: null, outside: false, ...fields })
  const shop = {
    figureId: 'shop-v0', type: 'class', title: 'Shop', path: 'shop', groups: [],
    nodes: [
      part('Order', { inside: { type: 'class', count: 1 } }),
      part('Receipt'),
      part('interface 1', { note: true }),
    ],
    edges: [{ id: 'Order>interface 1', from: 'Order', to: 'interface 1' }],
  }
  const order = {
    figureId: 'shop-v1', type: 'class', title: 'Order', path: 'shop.Order', groups: [], edges: [],
    nodes: [part('Line'), part('Copy', { outside: true, same: 'shop.Receipt' })],
  }
  const index = { version: 1, scope: 'shop', views: [shop, order] }
  assert.deepEqual(value(decodeIndex(value(encodeIndex(index)))), index)

  order.nodes[1].same = 'shop.interface%201'
  refused(encodeIndex(index), '$.views[1].nodes')
})

/** A note under OrderLine on a phone, with the words of the link that leaves there under the note. */
function withNote(y) {
  const input = structuredClone(scene)
  const owner = input.nodes.findIndex(({ id }) => id === 'OrderLine')
  const { sections: _, ...plain } = input.nodes[owner]
  const id = 'note 1'
  input.nodes.push({ ...plain, id, label: 'Kept', shape: 'note', attached: 'OrderLine' })
  const { wide, compact } = input.layouts
  const under = compact.boxes[owner].y + compact.boxes[owner].h
  const moved = (point) => (point.y > under ? { ...point, y: point.y + 100 } : point)
  compact.height += 100
  compact.boxes = compact.boxes.map(moved)
  for (const route of compact.routes) {
    route.points = route.points.map(moved)
    let far = 0
    route.distances = route.points.map(({ x, y }, i, all) =>
      (far += i ? Math.abs(x - all[i - 1].x) + Math.abs(y - all[i - 1].y) : 0))
    if (route.label) route.label = moved(route.label)
    for (const side of ['from', 'to']) if (route.ends?.[side]) route.ends[side] = moved(route.ends[side])
  }
  const note = { titleY: 24, lines: ['Kept'], subtitle: [], detailY: 40, details: [], rows: [] }
  compact.boxes.push({ ...note, id, x: 4, y: under + 16, w: 230, h: 40 })
  wide.boxes.push({ ...note, id, x: 8, y: wide.height, w: 230, h: 40 })
  wide.height += 60
  const link = input.edges.findIndex((edge) => edge.from === 'OrderLine' && edge.endWords?.from)
  compact.routes[link].ends.from.y = under + y
  return { input, location: '$.layouts.compact.routes[' + link + '].ends.from' }
}

test('words at a class with a note under it start under the note, and not on it or far below it', () => {
  const { input } = withNote(16 + 40 + 17)
  assert.deepEqual(value(validateScene(input)), input)
  for (const y of [17, 16 + 40 + 40]) {
    const { input: wrong, location } = withNote(y)
    refused(validateScene(wrong), location)
  }
})

test('a lollipop without a link is refused', () => {
  const input = structuredClone(scene)
  const [{ sections: _, ...plain }] = input.nodes
  input.nodes.push({ ...plain, id: 'interface 1', label: 'Port', shape: 'round', subtitle: '' })
  for (const layout of Object.values(input.layouts)) {
    const text = { titleY: 24, lines: ['Port'], subtitle: [], detailY: 48, details: [], rows: [] }
    layout.boxes.push({ ...text, id: 'interface 1', x: 8, y: layout.height, w: 84, h: 48 })
    layout.height += 60
  }
  refused(validateScene(input), '$.nodes[' + (input.nodes.length - 1) + ']')
})
