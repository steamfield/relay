/** What the drawing and text version of classes do in cases the shop doesn't have. */
import assert from 'node:assert/strict'
import { after, before, test } from 'node:test'
import { chromium } from 'playwright-core'
import { compile } from '@steamfield/relay'
import { outcome } from '@steamfield/relay/story'
import { describe, relations } from '../dist/render/description.js'
import { drawing } from '../dist/render/drawing.js'
import { allPrints } from '../dist/render/prints/all.js'
import { types } from '../dist/render/svg.js'
import { scene } from './class-fixtures.mjs'
import { value } from './fixtures.mjs'
import { toHex } from './palettes.mjs'

let browser, page
before(async () => {
  browser = await chromium.launch()
  page = await browser.newPage()
})
after(() => browser?.close())

/** Some of the shop's classes, with the links named here between them. */
function shop(ids, links = []) {
  const view = structuredClone(scene)
  view.nodes = view.nodes.filter(({ id }) => ids.includes(id))
  view.edges = view.edges.filter(({ id }) => links.includes(id))
  for (const layout of Object.values(view.layouts)) {
    layout.boxes = layout.boxes.filter(({ id }) => ids.includes(id))
    layout.routes = layout.routes.filter(({ key }) => links.includes(key))
  }
  return view
}

async function words(view) {
  await page.setContent(drawing(types, allPrints, view, value(outcome(view)), 'wide', 'light'))
  const drawn = await page.evaluate(() => [...document.querySelectorAll('text')].map((e) => ({
    text: e.textContent, x: Number(e.getAttribute('x')), fill: getComputedStyle(e).fill,
    href: e.closest('a')?.getAttribute('href'), legend: !!e.closest('[data-legend]'),
  })))
  return drawn.map((word) => ({ ...word, fill: toHex(word.fill) }))
}
const legendOf = (drawn) => drawn.filter((word) => word.legend).map((word) => word.text)
const spoken = (view) => describe(view, value(outcome(view)))
const both = (color) => ({ light: color, dark: color })

/** A part without rows to the right of the drawing. */
function small(view, id, label, shape, more) {
  const { sections, ...plain } = view.nodes[0]
  view.nodes.unshift({ ...plain, id, label, shape, ...more })
  for (const { boxes } of Object.values(view.layouts))
    boxes.unshift({
      id, x: 844, y: 14, w: 130, h: 48, titleY: 29, lines: [label], subtitle: [], detailY: 48, details: [], rows: [],
    })
}

test('a class with a dark color keeps ordinary ink on the plate of its methods', async () => {
  const view = shop(['Card'])
  view.nodes[0].paint = { fill: both('#112233'), text: both('#ffffff') }
  const drawn = (await words(view)).filter((word) => !word.legend)
  const inkOf = (text) => drawn.find((word) => word.text === text).fill
  assert.deepEqual(['Card', 'lastFour', 'Date', '−'].map(inkOf), ['#ffffff', '#ffffff', '#ffffff', '#ffffff'])
  assert.deepEqual(['pay(amount)', 'Receipt', '+'].map(inkOf), ['#121816', '#52605b', '#52605b'])
})

test('only the name of a class with an address is a link', async () => {
  const view = shop(['Order'])
  view.nodes[0].href = 'https://example.com/order'
  const linked = (await words(view)).filter((word) => word.href)
  assert.deepEqual(linked.map(({ text, href }) => [text, href]), [['Order', 'https://example.com/order']])
})

test('members line up under the name when none says who can use it', async () => {
  const view = shop(['Card'])
  for (const { rows } of view.nodes[0].sections) for (const row of rows) delete row.visibility
  const drawn = await words(view)
  assert.deepEqual(['lastFour', 'pay(amount)'].map((name) => drawn.find(({ text }) => text === name).x), [14, 14])
  assert.deepEqual(legendOf(drawn), ['what it can do'])
})

test('what only a hidden method has is not in the legend, and “more” is on the plate', async () => {
  const view = shop(['Order'])
  const methods = view.layouts.wide.boxes[0].sections[1]
  methods.rows.pop()
  methods.more = { y: 151, count: 1 }
  view.nodes[0].paint = { fill: both('#112233'), text: both('#ffffff') }
  const drawn = await words(view)
  const more = drawn.find(({ text }) => text === '1 more')
  assert.deepEqual([more.x, more.fill], [29, '#52605b'])
  assert.ok(!legendOf(drawn).includes('one shared by all'))
  assert.match(spoken(view).description, /nextNumber\(\), gives String, one shared by all/)
})

test('a solid and a dashed diamond that say the same are in the legend once, as the solid one', async () => {
  const view = shop(['OrderLine', 'Order', 'Card', 'Customer'], ['OrderLine>Order', 'Card>Customer'])
  for (const edge of view.edges) {
    edge.ends.to = 'diamond'
    edge.label = 'fills'
    delete edge.relation
  }
  view.edges[1].style = 'dotted'
  assert.deepEqual(legendOf(await words(view)).filter((word) => word === 'is part of'), ['is part of'])
  assert.equal(await page.locator('[data-legend] [stroke-dasharray]').count(), 0)
})

test('a link with a mark at both ends and no words is said once each way', () => {
  const view = shop(['Card', 'Customer'], ['Card>Customer'])
  const [edge] = view.edges
  Object.assign(edge, { ends: { from: 'triangle', to: 'hollow-diamond' }, label: '' })
  delete edge.relation
  assert.ok(spoken(view).description.endsWith(
    'Any number of Card belongs to one Customer. One Customer is a kind of any number of Card.'))
})

test('a note is said as one, after its class when it has one, and never names the diagram', () => {
  const view = shop(['PaymentMethod'])
  small(view, 'note 1', 'Shop only', 'note')
  small(view, 'note 2', 'Ask the bank', 'note', { attached: 'PaymentMethod' })
  const { title, description } = spoken(view)
  assert.equal(title, 'PaymentMethod')
  assert.match(description, /^Note: Shop only\. PaymentMethod, interface\. It can: .*own way\. Note: Ask the bank/)
  assert.match(relations(view), /<li>Note: Shop only<\/li>.*<li>Note: Ask the bank<\/li>/)
})

test('the end of a namespace can be heard', () => {
  const view = shop(['PaymentMethod', 'Customer'])
  view.groups = [{ id: 'Payments', label: 'Payments', nodes: ['PaymentMethod'] }]
  view.nodes.find(({ id }) => id === 'PaymentMethod').group = 'Payments'
  assert.match(spoken(view).description,
    /^Customer\. It has: .*gives Order\. Payments \(PaymentMethod, interface\. It can: .*own way\.\)$/)
})

test('a count that an author wrote keeps its small first letter', async () => {
  const view = value(await compile('classDiagram\nA "n" --> "N" B\nA "1" --> "N" B'))
  assert.match(relations(view), /<p>n A knows about N B\. One A knows about N B\.<\/p>/)
})

test('the text version says which class is outside', async () => {
  const view = shop(['Customer'])
  Object.assign(view.nodes[0], { outside: true })
  assert.match(spoken(view).description, /^Customer, outside\. /)
})
