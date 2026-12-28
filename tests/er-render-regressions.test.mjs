/** What the drawing and text version of tables do in cases the shop doesn't have. */
import assert from 'node:assert/strict'
import { after, before, test } from 'node:test'
import { chromium } from 'playwright-core'
import { outcome } from '@steamfield/relay/story'
import { relations } from '../dist/render/description.js'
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

/** The customer and the order with the link between them. */
function pair() {
  const view = structuredClone(scene)
  const kept = ['customer', 'order']
  view.nodes = view.nodes.filter(({ id }) => kept.includes(id))
  view.edges = view.edges.slice(0, 1)
  for (const layout of Object.values(view.layouts)) {
    layout.boxes = layout.boxes.filter(({ id }) => kept.includes(id))
    layout.routes = layout.routes.slice(0, 1)
  }
  return view
}

/** Draws a view the way a figure on a page does, and measures its text. */
async function words(view, layout = 'wide') {
  const svg = drawing(types, allPrints, view, value(outcome(view)), layout, 'light', 'store')
  await page.setContent('<!doctype html><body style="margin:0">' + svg)
  const drawn = await page.evaluate(() => {
    const { width, height } = document.querySelector('svg').getBoundingClientRect()
    return [...document.querySelectorAll('text')].map((e) => {
      const { left, right, top, bottom } = e.getBoundingClientRect()
      return {
        text: e.textContent, fill: getComputedStyle(e).fill, legend: !!e.closest('[data-legend]'),
        node: e.closest('[data-node]')?.dataset.node,
        whole: left >= 0 && right <= width && top >= 0 && bottom <= height,
      }
    })
  })
  return drawn.map((word) => ({ ...word, fill: toHex(word.fill) }))
}
const legendOf = (drawn) => drawn.filter((word) => word.legend).map((word) => word.text)
const caption = (view) => relations(view).replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ')

test('a page shows words at an end whole when they reach past every table', async () => {
  const view = pair()
  const wide = view.layouts.wide
  // The order is under the customer, and the link is near the right edge of both.
  Object.assign(wide, { width: 330, height: 442 })
  Object.assign(wide.boxes[1], { x: 14, y: 274 })
  Object.assign(wide.routes[0], {
    points: [{ x: 230, y: 146 }, { x: 230, y: 274 }], distances: [0, 128], label: { x: 230, y: 214 },
    ends: {
      from: { x: 244, y: 163, lines: ['one'], anchor: 'start' },
      to: { x: 244, y: 266, lines: ['any number'], anchor: 'start' },
    },
  })
  const drawn = await words(view)
  assert.ok(drawn.some((word) => word.text === 'any number'))
  assert.deepEqual(drawn.filter((word) => !word.whole).map((word) => word.text), [])
})

test('an entry wider than the drawing wraps, and the next one starts under it', async () => {
  const view = pair()
  view.edges[0].style = 'solid'
  for (const node of view.nodes) for (const row of node.sections[0].rows) delete row.keys
  const wide = view.layouts.wide
  Object.assign(wide, { width: 258, height: 442 })
  Object.assign(wide.boxes[1], { x: 14, y: 274 })
  wide.routes = []
  view.legend = [{ label: 'New', paint: { fill: { light: '#112233', dark: '#112233' } } }]
  const drawn = await words(view)
  const legend = legendOf(drawn)
  assert.ok(legend.length > 2)
  assert.equal(legend.join(' '), 'keeps data one can’t exist without the other New')
  assert.deepEqual(drawn.filter((word) => !word.whole).map((word) => word.text), [])
  const tops = await page.locator('[data-legend] text').evaluateAll((all) => all.map((e) => e.getBoundingClientRect().y))
  tops.reduce((above, y) => (assert.ok(y - above >= 15), y))
})

test('a key that only a hidden field has is not in the legend', async () => {
  const view = pair()
  const [customer] = view.nodes
  customer.sections[0].rows = Array.from({ length: 11 }, (_, i) =>
    ({ name: 'field' + (i + 1), type: 'int', ...(i === 10 && { keys: ['unique'] }) }))
  for (const { boxes } of Object.values(view.layouts)) {
    boxes[0].sections = [{
      rows: Array.from({ length: 10 }, (_, i) => ({ y: 53 + 22 * i, lines: ['field' + (i + 1)], type: ['int'] })),
      more: { y: 273, count: 1 },
    }]
  }
  assert.deepEqual(legendOf(await words(view)), ['keeps data', 'tells them apart', 'points to another table'])
})

test('an author’s fill replaces the store print while key plates keep Relay’s inks', async () => {
  const view = pair()
  view.nodes[0].paint = { fill: { light: '#112233', dark: '#112233' }, text: { light: '#ffeedd', dark: '#ffeedd' } }
  const drawn = (await words(view)).filter((word) => word.node === 'customer')
  assert.equal(drawn.length, 9)
  assert.deepEqual(drawn.map((word) => word.fill), [
    '#ffeedd', '#121816', '#52605b', '#ffeedd', '#ffeedd', '#121816', '#52605b', '#ffeedd', '#ffeedd',
  ])
  const fills = await page.locator('[data-node="customer"] rect')
    .evaluateAll((all) => all.map((e) => getComputedStyle(e).fill))
  assert.deepEqual(fills.map(toHex), ['#ffffff', '#112233', undefined, '#e0f5f7', '#e0f5f7'])
  const marks = await page.locator('[data-node="customer"] path[transform]')
    .evaluateAll((all) => all.map((e) => getComputedStyle(e).stroke))
  assert.deepEqual(marks.map(toHex), ['#36443e', '#36443e'])
  view.nodes[1].paint = view.nodes[0].paint
  assert.deepEqual(legendOf(await words(view, 'compact')), [
    'tells them apart', 'points to another table', 'no two the same',
  ])
})

test('two tables with one name are told apart, and a name keeps its own first letter', () => {
  const view = pair()
  view.nodes[0].label = view.nodes[1].label = 'order'
  Object.assign(view.edges[0], { ends: { from: 'none', to: 'any' }, endWords: { to: 'any number' } })
  assert.ok(caption(view).includes(' order (customer) places any number of order (order). '))
})

test('a table in a group is listed once, under the group, with its fields', () => {
  const view = pair()
  view.groups = [{ id: 'Sales', label: 'Sales', nodes: ['order'], inside: null }]
  view.nodes[1].group = 'Sales'
  const text = caption(view)
  assert.match(text, /joined_on, date Sales Order id, int, tells them apart/)
  assert.equal(text.split('placed_at, datetime').length, 2)
})
