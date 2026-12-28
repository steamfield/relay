/** What a reader sees and hears about the shop's tables, independently of the scene validator. */
import assert from 'node:assert/strict'
import { after, before, test } from 'node:test'
import { chromium } from 'playwright-core'
import { outcome } from '@steamfield/relay/story'
import { describe, relations } from '../dist/render/description.js'
import { drawing } from '../dist/render/drawing.js'
import { allPrints } from '../dist/render/prints/all.js'
import { types } from '../dist/render/svg.js'
import { scene } from './er-fixtures.mjs'
import { value } from './fixtures.mjs'
import { toHex } from './palettes.mjs'

let browser, page
before(async () => {
  browser = await chromium.launch()
  page = await browser.newPage()
})
after(() => browser?.close())

const poster = (view) => value(outcome(view))
function accounts(view) {
  const caption = relations(view).replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim()
  return [describe(view, poster(view)).description, caption]
}

/** Keep the tables and links named by their positions in the shop, in both drawings. */
function shop(nodes, edges = []) {
  const view = structuredClone(scene)
  view.nodes = nodes.map((i) => view.nodes[i])
  view.edges = edges.map((i) => view.edges[i])
  for (const layout of Object.values(view.layouts)) {
    layout.boxes = nodes.map((i) => layout.boxes[i])
    layout.routes = edges.map((i) => layout.routes[i])
  }
  return view
}

async function draw(view = scene, layout = 'wide', mode = 'light') {
  const svg = drawing(types, allPrints, view, poster(view), layout, mode)
  await page.setContent('<!doctype html><body style="margin:0">' + svg)
  const result = await page.evaluate(() => {
    const all = (selector) => [...document.querySelectorAll(selector)]
    const read = (e) => {
      const { x, y, width, height } = e.getBoundingClientRect()
      const style = getComputedStyle(e)
      return {
        node: e.closest('[data-node]')?.dataset.node, legend: !!e.closest('[data-legend]'),
        bounds: [x, y, width, height], fill: style.fill, stroke: style.stroke, dash: style.strokeDasharray,
      }
    }
    const shapes = all('svg *').filter((e) => e instanceof SVGGeometryElement).map(read)
    const words = all('text').map((e) => {
      const { x, y } = new DOMPoint(e.x.baseVal[0].value, e.y.baseVal[0].value).matrixTransform(e.getCTM())
      const style = getComputedStyle(e)
      return {
        ...read(e), text: e.textContent, x, y, anchor: style.textAnchor,
        size: parseFloat(style.fontSize), weight: Number(style.fontWeight),
      }
    })
    return { words, shapes, paper: read(document.querySelector('svg')).bounds }
  })
  for (const item of [...result.words, ...result.shapes]) {
    item.fill = toHex(item.fill)
    item.stroke = toHex(item.stroke)
  }
  return result
}

const at = ({ text, x, y }) => [text, x, y]

for (const [mode, face, border, ink, muted, store, ground] of [
  ['light', '#ffffff', '#36443e', '#121816', '#52605b', '#8fdfe6', '#e0f5f7'],
  ['dark', '#1b2824', '#a9bbb2', '#edf3f0', '#bac9c2', '#1d6b74', '#17363a'],
]) {
  test(mode + ' tables have plain faces, ink for names and muted types at the right', async () => {
    const { shapes, words } = await draw(scene, 'wide', mode)
    const faces = shapes.filter((s) => s.node && s.bounds[2] === 230)
    assert.equal(faces.length, 18)
    for (const node of scene.nodes) {
      const layers = faces.filter((s) => s.node === node.id)
      const [x, y, w, h] = layers[1].bounds
      assert.deepEqual(layers.map((s) => [...s.bounds, s.fill, s.stroke]), [
        [x + 6, y + 6, w, h, store, undefined],
        [x, y, w, h, face, undefined],
        [x, y, w, h, undefined, border],
      ])
    }
    const plates = (id) => shapes.filter((s) => s.node === id && s.fill === ground).map((s) => s.bounds)
    assert.deepEqual(plates('customer'), [[20, 52, 218, 22], [20, 96, 218, 22]])
    assert.deepEqual(plates('item'), [[435, 312, 218, 44]])
    const rows = words.filter((w) => w.node === 'item' && w.y > 301)
    const names = rows.filter((w) => w.anchor === 'start').map((w) => [...at(w), w.fill, w.size, w.weight])
    assert.deepEqual(names, [
      ['order_id', 482, 327, ink, 13, 650], ['product_id', 482, 349, ink, 13, 650],
      ['quantity', 482, 371, ink, 13, 400], ['price', 482, 393, ink, 13, 400],
    ])
    assert.deepEqual(rows.filter((w) => w.anchor === 'end').map((w) => [...at(w), w.fill]), [
      ['int', 645, 327, muted], ['int', 645, 349, muted],
      ['int', 645, 371, muted], ['decimal', 645, 393, muted],
    ])
  })
}

test('the two keys share a row, with separate marks for each key', async () => {
  const { shapes } = await draw()
  // The key, arrow and circled one have different outlines even at the same scale.
  const marks = (node) => shapes.filter((s) => s.node === node && ![230, 218].includes(s.bounds[2]))
    .map((s) => s.bounds).sort()
  assert.deepEqual(marks('item'), [
    [444.3125, 319.875, 11.8125, 5.25], [461.4375, 319, 13.125, 7],
    [444.3125, 341.875, 11.8125, 5.25], [461.4375, 341, 13.125, 7],
  ].sort())
  assert.deepEqual(marks('payment'), [
    [859.3125, 59.875, 11.8125, 5.25], [858.4375, 81, 13.125, 7], [877.75, 79.25, 10.5, 10.5],
  ].sort())
})

test('a Hebrew table name stays inside its face even without fields', async () => {
  const view = shop([0])
  const box = view.layouts.wide.boxes[0]
  view.nodes[0].label = 'לקוח'
  delete view.nodes[0].sections
  Object.assign(box, { lines: ['לקוח'], h: 44, detailY: 44 })
  delete box.sections
  view.nodes[0].shape = 'cylinder'
  const { words, shapes } = await draw(view)
  const print = shapes.filter((s) => s.node && s.fill)
  assert.deepEqual(print.map((s) => s.fill), ['#8fdfe6', '#ffffff'])
  const [left, top, width, height] = print[1].bounds
  assert.deepEqual(print[0].bounds, [left + 6, top + 6, width, height])
  const [x, , w] = words.find((word) => word.text === 'לקוח').bounds
  assert.ok(x >= 14 && x + w <= 244)
})

test('markup in a prepared field name stays text in the drawing and caption', async () => {
  const view = shop([0])
  view.nodes[0].sections[0].rows[1].name = 'a<tspan>b</tspan>'
  view.layouts.wide.boxes[0].sections[0].rows[1].lines = ['a<tspan>b</tspan>']
  const { words } = await draw(view)
  assert.ok(words.some((word) => word.text === 'a<tspan>b</tspan>'))
  await page.setContent(relations(view))
  assert.ok((await page.locator('body').textContent()).includes('a<tspan>b</tspan>'))
})

test('a long field uses its placed lines and its type follows on a separate baseline', async () => {
  const view = shop([0])
  const box = view.layouts.wide.boxes[0]
  box.h = box.detailY = 190
  view.nodes[0].sections[0].rows[3].name = 'date_customer_joined_the_store'
  Object.assign(box.sections[0].rows[3], {
    lines: ['date_customer_', 'joined_the_store'], typeY: 155, type: ['calendar_', 'date'],
  })
  view.nodes[0].sections[0].rows[3].type = 'calendar_date'
  view.nodes[0].sections[0].rows[3].keys = ['foreign']
  const { words, shapes } = await draw(view)
  assert.deepEqual(shapes.filter((s) => s.fill === '#e0f5f7').map((s) => s.bounds),
    [[20, 52, 218, 22], [20, 96, 218, 102]])
  const positions = Object.fromEntries(words.map((w) => [w.text, [w.x, w.y]]))
  assert.deepEqual(positions.date_customer_, [49, 133])
  assert.deepEqual(positions.calendar_, [230, 169])
  assert.deepEqual(positions.date, [230, 187])
  const [x, y] = positions.joined_the_store
  assert.ok(x === 49 && y > 133 && y < 169)
})

test('the link that opens another diagram sits under the last field', async () => {
  const view = shop([0])
  view.nodes[0].inside = { type: 'er', count: 2 }
  const box = view.layouts.wide.boxes[0]
  box.h = box.detailY = 164
  const { words, shapes } = await draw(view)
  assert.deepEqual(shapes.find((s) => s.node && s.fill === '#8fdfe6').bounds, [20, 20, 230, 164])
  const opening = words.find((w) => w.node === 'customer' && w.text === '2 tables')
  assert.ok(opening && opening.bounds[1] > 133 && opening.y < 178)
})

function fields(count) {
  const view = shop([0])
  const rows = Array.from({ length: count }, (_, i) => ({ name: 'field' + (i + 1), type: 'int' }))
  view.nodes[0].sections[0].rows = rows
  const box = view.layouts.wide.boxes[0]
  box.h = box.detailY = count === 10 ? 264 : 286
  const section = box.sections[0]
  section.rows = rows.slice(0, 10).map(({ name }, i) => ({ y: 53 + 22 * i, lines: [name], type: ['int'] }))
  if (count > 10) section.more = { y: 273, count: count - 10 }
  return view
}

for (const [count, more] of [
  [10, []], [11, [['1 more', 287, '#52605b']]], [16, [['6 more', 287, '#52605b']]],
]) {
  test(count + ' fields show ten names and count only the ones left out', async () => {
    const view = fields(count)
    if (count === 16) for (const row of view.nodes[0].sections[0].rows) row.keys = ['primary']
    const { words, shapes } = await draw(view)
    const plates = shapes.filter((s) => s.fill === '#e0f5f7')
    assert.deepEqual(plates.map((s) => s.bounds), count === 16 ? [[20, 52, 218, 220]] : [])
    const shown = words.filter((w) => w.node === 'customer' && w.text !== 'int')
    assert.deepEqual(shown.slice(0, 11).map((w) => w.text), [
      'Customer', 'field1', 'field2', 'field3', 'field4', 'field5',
      'field6', 'field7', 'field8', 'field9', 'field10',
    ])
    assert.deepEqual(shown.slice(11).map((w) => [w.text, w.y, w.fill]), more)
  })
}

test('both text versions give all eleven fields instead of the drawing’s count', () => {
  for (const text of accounts(fields(11))) {
    assert.deepEqual(text.match(/field\d+, int/g), [
      'field1, int', 'field2, int', 'field3, int', 'field4, int', 'field5, int', 'field6, int',
      'field7, int', 'field8, int', 'field9, int', 'field10, int', 'field11, int',
    ])
    assert.doesNotMatch(text, /1 more/)
  }
})

test('the caption lists each table with its own fields, key meanings and comments', async () => {
  await page.setContent(relations(shop([0, 3])))
  const tables = await page.locator('li').evaluateAll((items) => items
    .filter((e) => !e.parentElement.closest('li'))
    .map((e) => e.innerText.replace(/\s+/g, ' ').trim()))
  assert.equal(tables.length, 2)
  assert.match(tables[0], /^Customer.*id, int, tells them apart/)
  assert.match(tables[0], /email, string, no two the same: Where the receipt goes/)
  assert.match(tables[1], /^Order line.*order_id, int, tells them apart.*points to another table/)
  assert.match(tables[1], /price, decimal/)
})

test('a dashed link with no label has no middle words and reads as “goes with”', async () => {
  const view = shop([0, 2], [0])
  view.edges[0].label = ''
  view.layouts.wide.routes[0].label = null
  for (const text of accounts(view)) {
    assert.match(text, /One Customer goes with any number of Order\./)
    assert.doesNotMatch(text, /can’t exist/)
  }
  const { words } = await draw(view)
  assert.deepEqual(words.filter((w) => !w.node && !w.legend).map(at).sort(), [
    ['any number', 423, 52], ['one', 250, 52],
  ])
})

test('both accounts keep names as written and say which table needs the one on the right', () => {
  for (const text of accounts(scene)) {
    assert.match(text, /Any number of Order line is for one Product\./)
    assert.match(text, /Order line can’t exist without Product\./)
    assert.match(text, /One Order is paid by one or none (of )?Payment\./)
    assert.match(text, /One Order contains at least one (of )?Order line\./)
  }
})

for (const [from, to, first, last] of [
  ['one', 'one', 'one', 'one'], ['any', 'some', 'any number', 'at least one'],
]) {
  test('a solid link from ' + first + ' to ' + last + ' names no single dependent table', () => {
    const view = shop([2, 3], [4])
    Object.assign(view.edges[0], { ends: { from, to }, endWords: { from: first, to: last } })
    for (const text of accounts(view)) assert.match(text, /One can’t exist without the other\./)
  })
}

test('the solid and dashed lines stop 20 pixels short of each marked end, including rings', async () => {
  const { shapes } = await draw()
  const wires = shapes.filter((s) => !s.node && !s.legend && s.stroke && Math.max(...s.bounds.slice(2)) > 30)
  assert.deepEqual(wires.map((s) => [...s.bounds, s.dash]).sort(), [
    [264, 64, 145, 0, '4px, 5px'], [129, 166, 0, 88, '4px, 5px'], [264, 136, 145, 214, '4px, 5px'],
    [679, 64, 145, 0, '4px, 5px'], [544, 188, 0, 66, 'none'], [679, 330, 145, 0, 'none'],
  ].sort())
})

/** Probe strokes in drawing coordinates, so the paths can be translated, turned or drawn in place. */
async function strokes(points) {
  return page.evaluate((points) => {
    const marks = [...document.querySelectorAll('svg *')].filter((e) =>
      e instanceof SVGGeometryElement && !e.closest('[data-node], [data-legend]') &&
      getComputedStyle(e).stroke !== 'none')
    return points.map(([x, y]) => marks.some((e) =>
      e.isPointInStroke(new DOMPoint(x, y).matrixTransform(e.getCTM().inverse()))))
  }, points)
}

test('one has two bars, one or none has one bar and a ring', async () => {
  await draw()
  assert.deepEqual(await strokes([[252, 59], [257, 69], [836, 59], [831, 69], [826, 59.5], [826, 68.5]]),
    [true, true, true, false, true, true])
})

test('the three toes face the table, with a ring for any number and a bar for at least one', async () => {
  await draw()
  // At Order from the left, Order line from the right and Order line from above.
  const points = [
    [428, 57.5], [428, 64], [428, 70.5], [411, 59.5], [411, 68.5],
    [660, 323.5], [660, 330], [660, 336.5], [677, 325.5],
    [537.5, 273], [544, 273], [550.5, 273], [539, 257], [549, 257],
  ]
  const ink = await strokes(points)
  assert.deepEqual(points.filter((_, i) => !ink[i]), [])
})

test('a Mermaid parent end has neither a mark nor words and the line reaches the table', async () => {
  const view = shop([0, 2], [0])
  Object.assign(view.edges[0], { style: 'solid', ends: { from: 'none', to: 'any' },
    endWords: { to: 'any number' } })
  delete view.layouts.wide.routes[0].ends.from
  const { words, shapes } = await draw(view)
  assert.deepEqual(words.filter((w) => !w.node && !w.legend).map(at).sort(), [
    ['any number', 423, 52], ['places', 336, 68],
  ])
  const line = shapes.filter((s) => s.stroke && s.bounds[0] === 244)
  assert.deepEqual(line.map((s) => s.bounds), [[244, 64, 165, 0]])
  const probes = await strokes([[252, 59], [257, 69], [245, 57.5], [262, 59.5]])
  assert.deepEqual(probes, [false, false, false, false])
})

test('a link to a subgraph puts its toes and words at the frame and names the group', async () => {
  const view = shop([0, 2], [0])
  view.groups = [{ id: 'Sales', label: 'Sales', nodes: ['order'], inside: null }]
  view.nodes[1].group = 'Sales'
  const wide = view.layouts.wide
  wide.groups = [
    { id: 'Sales', x: 429, y: 14, w: 258, h: 210, headingX: 443, headingY: 37, headingWidth: 42 },
  ]
  Object.assign(wide.boxes[1], { x: 443, y: 54 })
  Object.assign(view.edges[0], { id: 'customer>Sales', to: 'Sales' })
  wide.routes[0].key = 'customer>Sales'
  const { words } = await draw(view)
  assert.deepEqual(words.filter((w) => ['Sales', 'any number'].includes(w.text)).map(at).sort(),
    [['Sales', 443, 37], ['any number', 423, 52]])
  assert.deepEqual(await strokes([[428, 57.5], [428, 70.5]]), [true, true])
  for (const text of accounts(view)) assert.match(text, /One Customer places any number of Sales\./)
})

test('the words start or end on the side nearest the line, including a wrapped phone label', async () => {
  const view = shop([2, 5], [3])
  const wide = await draw(view)
  const ends = ({ words }) => words.filter((w) => /^one|^none$/.test(w.text) && !w.legend)
    .map((w) => [...at(w), w.anchor, w.size])
  assert.deepEqual(ends(wide), [['one', 665, 52, 'start', 12], ['one or none', 838, 52, 'end', 12]])
  view.layouts.compact.routes[0].ends.to.lines = ['one or', 'none']
  const phone = ends(await draw(view, 'compact'))
  assert.deepEqual(phone.slice(0, 2), [['one', 240, 566, 'start', 12], ['one or', 240, 1165, 'start', 12]])
  assert.equal(phone.length, 3)
  assert.ok(phone[2][0] === 'none' && phone[2][1] === 240 && phone[2][2] > 1165)
})

test('the same link reads down without an arrow and up with an arrow only on the drawing', async () => {
  const view = shop([1, 2], [2])
  for (const [layout, expected] of [['wide', 'goes to'], ['compact', 'goes to ↑']]) {
    const { words } = await draw(view, layout)
    const label = words.filter((w) => !w.node && !w.legend && !['one', 'any number'].includes(w.text))
    assert.equal(label.map((w) => w.text).join(' ').replace(/\s+/g, ' '), expected)
  }
  for (const text of accounts(view)) {
    assert.match(text, /Any number of Order goes to one Address\./)
    assert.doesNotMatch(text, /[↑↓]/)
  }
})

test('a right-to-left link puts a left arrow after the author’s words', async () => {
  const view = shop([0, 2], [0])
  const route = view.layouts.wide.routes[0]
  view.layouts.wide.boxes[0].x = 429
  view.layouts.wide.boxes[1].x = 14
  route.points.reverse()
  route.reads = 'left'
  Object.assign(route.ends.from, { x: 423, anchor: 'end' })
  Object.assign(route.ends.to, { x: 250, anchor: 'start' })
  const { words } = await draw(view)
  assert.match(words.map((w) => w.text).join(' '), /places\s*←/)
  for (const text of accounts(view)) assert.doesNotMatch(text, /←/)
})

const keys = ['tells them apart', 'points to another table', 'no two the same']
const solid = 'one can’t exist without the other'
const dashed = 'each can exist alone'
const meanings = ({ words }) => words.filter((w) => w.legend).map((w) => w.text).sort()

for (const [style, view, expected] of [
  ['dashed', shop([0, 2], [0]), keys],
  ['solid', shop([2, 3], [4]), [keys[0], keys[1], solid]],
]) {
  test('with only ' + style + ' links the legend explains the keys and dependencies in use', async () => {
    assert.deepEqual(meanings(await draw(view)), ['keeps data', ...expected].sort())
  })
}

test('all six legend samples and meanings fit below the tables at 288 pixels', async () => {
  const view = shop([0, 1, 2, 3], [1, 4])
  Object.assign(view.layouts.compact, { width: 288, height: 844 })
  const result = await draw(view, 'compact')
  const [, , width, height] = result.paper
  assert.equal(width, 288)
  assert.deepEqual(meanings(result), ['keeps data', ...keys, solid, dashed].sort())
  assert.equal(result.words.find((w) => w.legend).text, 'keeps data')
  const marks = result.shapes.filter((s) => s.legend)
  assert.deepEqual(marks.slice(0, 3).map((s) => s.fill), ['#8fdfe6', '#ffffff', undefined])
  assert.deepEqual(marks.map((s) => [...s.bounds.slice(2), s.dash]).sort(), [
    [11.8125, 5.25, 'none'], [13.125, 7, 'none'], [10.5, 10.5, 'none'],
    [30, 20, 'none'], [30, 20, 'none'], [30, 20, 'none'],
    [30, 0, 'none'], [30, 0, '4px, 5px'],
  ].sort())
  for (const { bounds: [x, y, w, h] } of [...marks, ...result.words.filter((w) => w.legend)])
    assert.ok(x >= 0 && x + w <= width && y >= 844 && y + h <= height)
})
