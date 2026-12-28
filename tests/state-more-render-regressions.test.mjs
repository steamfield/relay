/** What opens from a state, stacked notes and nested regions, which the approved drawing doesn't have. */
import assert from 'node:assert/strict'
import { after, before, test } from 'node:test'
import { chromium } from 'playwright-core'
import { compile, renderFigure, renderSvg } from '@steamfield/relay'
import { outcome } from '@steamfield/relay/story'
import { describe, relations } from '../dist/render/description.js'
import { drawing } from '../dist/render/drawing.js'
import { allPrints } from '../dist/render/prints/all.js'
import { types } from '../dist/render/svg.js'
import { value } from './fixtures.mjs'
import { scene } from './state-regions-fixtures.mjs'

let browser, page
before(async () => {
  browser = await chromium.launch()
  page = await browser.newPage()
})
after(() => browser?.close())

const poster = (view) => value(outcome(view))
const show = (view, layout = 'wide') =>
  page.setContent('<!doctype html><body style="margin:0">' + drawing(types, allPrints, view, poster(view), layout, 'light'))
const find = (view, id) => view.nodes.find((n) => n.id === id)
const placed = (view, id) => view.layouts.wide.boxes.find((b) => b.id === id)

/** The words of a part or a group, with the position of each on the page. */
const wordsOf = (selector) => page.locator(selector + ' text').evaluateAll((items) => items.map((e) => {
  const { x, y } = new DOMPoint(e.x.baseVal[0].value, e.y.baseVal[0].value).matrixTransform(e.getCTM())
  return [e.textContent, x, y, e.getAttribute('fill')]
}))

/** The box around each dotted line that isn't a link. */
const dotted = () => page.locator('svg path').evaluateAll((items) => items
  .filter((e) => getComputedStyle(e).strokeDasharray !== 'none' && !e.closest('[data-route], [data-node]'))
  .map((e) => {
    const { x, y, width, height } = e.getBoundingClientRect()
    return [x, y, width, height]
  }))

test('a state that opens a diagram says what is in it under its name, and has one face for the control', async () => {
  const order = structuredClone(scene)
  find(order, 'charging').inside = { type: 'flowchart', count: 4 }
  placed(order, 'charging').h = 80
  await show(order)
  assert.deepEqual(await wordsOf('[data-node="charging"]'), [
    ['Charging', 356, 121, '#121816'], ['4 inside', 356, 155, '#2254b5'],
  ])
  assert.equal(await page.locator('[data-node="charging"] .face').count(), 1)
  // The icon ends 16 px from the right edge, as the words start 16 px from the left one.
  const icon = await page.locator('[data-node="charging"] path').boundingBox()
  assert.equal(Math.round(icon.x + icon.width), 468)
})

test('a composite state that opens a diagram says so in its heading and in the text version', async () => {
  const order = structuredClone(scene)
  order.groups[0].inside = { type: 'sequence', count: 5 }
  await show(order)
  assert.deepEqual(await wordsOf('[data-group="Shipping"]'), [['Shipping · 5 messages', 572, 45, '#3b4843']])
  assert.match(describe(order, poster(order)).description, /Shipping holds two things at once · 5 messages\. In the first:/)
})

test('the label of a region is lighter and smaller than the heading of the composite state', async () => {
  await show(scene)
  const looks = await page.locator('[data-group] text').evaluateAll((items) => items.map((e) => {
    const { fontSize, fontWeight } = getComputedStyle(e)
    return [e.textContent, fontSize, fontWeight]
  }))
  assert.deepEqual(looks, [
    ['Shipping', '14px', '650'], ['Together, 1 of 2', '13px', '400'], ['Together, 2 of 2', '13px', '400'],
  ])
})

test('a state from outside the view keeps its dashed outline and quiet name', async () => {
  const order = structuredClone(scene)
  find(order, 'placed').outside = true
  await show(order)
  assert.equal(await page.locator('[data-node="placed"] .face').evaluate((e) => getComputedStyle(e).strokeDasharray), '5px, 4px')
  assert.deepEqual(await wordsOf('[data-node="placed"]'), [['Placed', 72, 173, '#52605b']])
})

/** The order with a second note on Placed, at this place on the wide drawing. */
function twoNotes(at) {
  const order = structuredClone(scene)
  order.nodes.push({ ...find(order, 'note 1'), id: 'note 3', label: 'Paid by card' })
  order.layouts.wide.boxes.push({ ...placed(order, 'note 1'), ...at, id: 'note 3', h: 34, lines: ['Paid by card'] })
  return order
}

test('a second note above the first runs its line behind it to the state', async () => {
  await show(twoNotes({ x: 56, y: 10 }))
  assert.deepEqual(await dotted(), [[122, 114, 0, 28], [724, 366, 61, 0], [122, 44, 0, 98]])
  const covers = await page.evaluate(() => document.elementFromPoint(122, 75).closest('[data-node]')?.dataset.node)
  assert.equal(covers, 'note 1')
})

test('a note that stands clear of its state is joined to the note before it', async () => {
  const order = twoNotes({ x: 216, y: 44 })
  Object.assign(placed(order, 'note 1'), { x: 216, y: 142 })
  await show(order)
  assert.deepEqual(await dotted(), [[188, 168, 28, 0], [724, 366, 61, 0], [284, 78, 0, 64]])
})

test('a note inside its composite state has no line', async () => {
  const order = structuredClone(scene)
  find(order, 'note 1').attached = 'Shipping'
  await show(order)
  assert.deepEqual(await dotted(), [[724, 366, 61, 0]])
})

test('a legend with only an author’s color still shows it', async () => {
  const order = structuredClone(scene)
  order.nodes = order.nodes.filter((n) => !n.mark)
  order.edges = []
  order.layouts.wide.routes = []
  order.legend = [{ label: 'Can cancel', paint: { fill: { light: '#f4a6a0', dark: '#532d33' } } }]
  await show(order)
  assert.deepEqual((await wordsOf('[data-legend]')).map(([text]) => text), ['Can cancel'])
})

/** Every text version a reader can get: with a lone SVG, and under a figure. */
const accounts = (view) => [
  describe(view, poster(view)).description,
  relations(view).replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' '),
]

test('the start of each region says which of the things in Shipping it starts', () => {
  for (const text of accounts(scene)) {
    assert.match(text, /\. The first thing in Shipping starts at On its way\./)
    assert.match(text, /\. The second thing in Shipping starts at Invoice due\./)
    assert.doesNotMatch(text, /Together/)
  }
})

test('regions inside a region are said in brackets, so the outer second one stays apart', () => {
  const order = structuredClone(scene)
  const [, first] = order.groups
  const inner = (index, nodes) => ({
    ...first, id: 'Route region ' + index, nodes, parent: 'Route', region: { index, count: 2 },
  })
  first.nodes = ['start of Shipping 1']
  order.groups.push(
    { id: 'Route', label: 'Route', nodes: [], parent: first.id, inside: null },
    inner(1, ['moving']), inner(2, ['door']),
  )
  assert.match(describe(order, poster(order)).description, new RegExp(
    'Shipping holds two things at once\\. In the first: Route holds two things at once ' +
    '\\(In the first: On its way\\. In the second: At the door\\)\\. In the second: Invoice due, Invoice sent\\.',
  ))
})

test('a note with the same words as a state does not make the state spell out its ID', () => {
  const order = structuredClone(scene)
  find(order, 'note 1').label = 'Packing'
  for (const text of accounts(order)) assert.doesNotMatch(text, /Packing \(/)
})

test('states with one name in two regions are told apart by the state around them', () => {
  const order = structuredClone(scene)
  find(order, 'due').label = 'On its way'
  for (const text of accounts(order)) {
    assert.match(text, /On its way \(Shipping, moving\) goes to At the door\./)
    assert.match(text, /On its way \(Shipping, due\) goes to Invoice sent\./)
  }
})

test('a diagram without groups says each note after its state', async () => {
  const input = value(await compile('stateDiagram-v2\n  A --> B\n  note right of A : Verify first'))
  assert.match(value(renderSvg(input)), />A \(Note: Verify first\)\. B\. A goes to B\.<\/desc>/)
  await page.setContent(value(renderFigure(input, { instanceId: 'notes' })))
  assert.equal(
    await page.locator('.relay-relations').evaluate((el) => el.innerHTML),
    '<ul><li>A<ul><li>Note: Verify first</li></ul></li><li>B</li></ul><p>A goes to B.</p>',
  )
})

for (const word of ['Processing', 'payment_provider_unavailable'])
  test('a narrow drawing without marks is as wide as the legend needs for ' + word, async () => {
    const input = value(await compile(`stateDiagram-v2
  direction TB
  A:::hot --> B
  classDef hot fill:#123abc
  %%@relay 1
  %%@legend hot "${word}"`))
    await page.setContent(value(renderFigure(input, { instanceId: 'legend' })))
    for (const layout of ['wide', 'compact']) {
      const svg = page.locator(`svg[data-layout="${layout}"]`)
      assert.deepEqual(await svg.locator('[data-legend] text').allTextContents(), [word])
      const [left, , width] = (await svg.getAttribute('viewBox')).split(' ').map(Number)
      // Relay's envelope gives these words 77.5 and 215.5 px, after a swatch of 40 and a margin of 14.
      const end = { Processing: 131.5, payment_provider_unavailable: 269.5 }[word]
      assert.ok(width >= end && width <= 328 && left >= 0, [left, width].join())
    }
  })
