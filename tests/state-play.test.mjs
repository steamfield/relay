/** What changes on the map while an order moves, independent of the published story check. */
import assert from 'node:assert/strict'
import { after, before, test } from 'node:test'
import { chromium } from 'playwright-core'
import { frameAt, outcome } from '@steamfield/relay/story'
import { drawing } from '../dist/render/drawing.js'
import { allPrints } from '../dist/render/prints/all.js'
import { types } from '../dist/render/svg.js'
import { value } from './fixtures.mjs'
import { dark, light, toHex } from './palettes.mjs'
import { scene as simple } from './state-fixtures.mjs'
import { scene, steps, storyOf } from './state-play-fixtures.mjs'

let browser, page
before(async () => {
  browser = await chromium.launch()
  page = await browser.newPage()
})
after(() => browser?.close())

const blue = '#2254b5'

/** Measure the ink in drawing coordinates, including translations of the whole part or its face. */
async function draw(moment, { input = scene, layout = 'wide', mode = 'light' } = {}) {
  const frame = value(typeof moment === 'number' ? frameAt(input, moment) : outcome(input, moment))
  const svg = drawing(types, allPrints, input, frame, layout, mode, moment === undefined ? 'order' : undefined)
  await page.setContent('<!doctype html><body style="margin:0">' + svg)
  const items = await page.evaluate(() => {
    const elements = [...document.querySelectorAll('svg *')]
    return elements.filter((el) => el instanceof SVGGeometryElement || el instanceof SVGTextElement)
      .map((el) => {
        const style = getComputedStyle(el)
        const { x, y, width, height } = el.getBoundingClientRect()
        const owner = el.closest('[data-node], [data-group]')?.dataset
        const point = el instanceof SVGTextElement &&
          new DOMPoint(el.x.baseVal[0].value, el.y.baseVal[0].value).matrixTransform(el.getCTM())
        return {
          part: owner?.node ?? owner?.group,
          route: el.closest('[data-route]')?.dataset.route,
          box: [x, y, width, height],
          fill: style.fill, stroke: style.stroke, line: parseFloat(style.strokeWidth),
          text: el.textContent, weight: Number(style.fontWeight), at: point && [point.x, point.y],
        }
      })
  })
  for (const item of items) {
    item.fill = toHex(item.fill)
    item.stroke = toHex(item.stroke)
  }
  return items
}

const now = (items) => items.filter((s) => s.text === 'Now').map((s) => s.part).sort()
const isCount = (item) => /of \d+ here/.test(item.text)
const counts = (items) => items.filter(isCount).map((s) => s.text)
const outline = (items, id) => items.filter((s) => s.part === id && s.stroke).map((s) => [s.stroke, s.line])

test('the current state has a blue edge six pixels below and to the right of its face', async () => {
  const items = await draw('place')
  const fills = items.filter((s) => s.part === 'placed' && s.fill && s.box[2] === 132)
  assert.deepEqual(fills.map((s) => [s.fill, ...s.box]), [
    [blue, 62, 148, 132, 52],
    ['#ffffff', 56, 142, 132, 52],
  ])
  assert.deepEqual(outline(items, 'placed'), [[blue, 1.75]])
  assert.deepEqual(outline(items, 'charging'), [['#36443e', 1.25]])
})

test('the dot and Now share the name row, measured from the right edge of the state', async () => {
  const items = await draw('place')
  const word = items.find((s) => s.text === 'Now')
  assert.deepEqual(now(items), ['placed'])
  assert.deepEqual([word.at, word.fill, word.weight], [[150, 173], blue, 650])
  const dots = items.filter((s) => s.part === 'placed' && s.fill === blue && s.box[2] === 9)
  assert.deepEqual(dots.map((s) => s.box), [[135.5, 163.5, 9, 9]])
})

test('the current state keeps the author’s fill and lettering under a blue outline', async () => {
  const input = structuredClone(scene)
  input.nodes[0].paint = {
    fill: { light: '#ffb0d5', dark: '#8c3768' },
    text: { light: '#511212', dark: '#fffafa' },
    line: { light: '#893939', dark: '#ffaaaa' },
  }
  const items = await draw('place', { input, mode: 'dark' })
  const state = items.filter((s) => s.part === 'placed')
  assert.ok(state.some((s) => s.fill === '#8c3768' && s.box[2] === 132))
  assert.ok(state.some((s) => s.fill === '#95baff' && s.box[0] === 62))
  assert.equal(state.find((s) => s.text === 'Placed').fill, '#fffafa')
  assert.deepEqual(outline(items, 'placed'), [['#95baff', 1.75]])
  assert.deepEqual(outline(await draw('prepare', { input, mode: 'dark' }), 'placed'), [['#ffaaaa', 1.25]])
})

test('even a pale team color replaces blue on the whole current state', async () => {
  const palette = { light: { ...light, action: '#fffefa' }, dark }
  const items = await draw('place', { input: { ...scene, palette } })
  const color = items.filter((s) => s.part === 'placed' && s.fill === '#fffefa')
  assert.deepEqual(outline(items, 'placed'), [['#fffefa', 1.75]])
  assert.ok(color.some((s) => s.text === 'Now'))
  assert.ok(color.some((s) => s.box[2] === 9))
  assert.ok(color.some((s) => s.box[2] === 132))
})

test('Shipping has a blue outline and only the states in its two regions say Now', async () => {
  const items = await draw('ship')
  assert.deepEqual(now(items), ['due', 'moving'])
  assert.deepEqual(outline(items, 'Shipping'), [[blue, 1.75]])
  for (const id of ['Shipping region 1', 'Shipping region 2'])
    assert.deepEqual(outline(items, id), [['#7b8983', 1]])
  assert.deepEqual(outline(await draw('deliver'), 'Shipping'), [['#7b8983', 1]])
})

test('without an inner start the heading itself says Now', async () => {
  const input = structuredClone(simple)
  const start = 'start of Shipping'
  input.nodes = input.nodes.filter((n) => n.id !== start)
  input.groups[0].nodes = ['packing']
  input.edges = input.edges.filter((e) => e.from !== start)
  for (const layout of Object.values(input.layouts)) {
    layout.boxes = layout.boxes.filter((b) => b.id !== start)
    layout.routes = layout.routes.filter((r) => r.key !== 'start of Shipping>packing')
  }
  input.story = storyOf(input, [{ id: 'ship', phases: [['placed>check'], ['check>Shipping']] }])
  const items = await draw('ship', { input })
  assert.deepEqual(now(items), ['Shipping'])
  const word = items.find((s) => s.text === 'Now')
  assert.equal(word.at[1], 57)
  assert.ok(word.at[0] > 494 && word.at[0] < 644)
})

for (const [layout, box] of [
  ['wide', [509, 98, 6, 140]],
  ['compact', [47, 314, 184, 6]],
]) {
  test(layout + ' puts the blue count beside the waiting join and releases Packing', async () => {
    const items = await draw('prepare', { layout })
    assert.deepEqual(now(items), ['charging'])
    assert.deepEqual(counts(items), ['1 of 2 here'])
    const bar = items.find((s) => s.part === 'meet' && s.box[2] === box[2])
    assert.deepEqual(bar?.box, box)
    assert.equal(bar.fill, blue)
    const word = items.find((s) => s.text === '1 of 2 here')
    assert.equal(word.fill, blue)
    const [x, y, w, h] = word.box
    const [left, top, across, down] = bar.box
    const middle = { x: left + across / 2, y: top + down / 2 }
    if (layout === 'wide') assert.ok(y >= top + down && x < middle.x && x + w > middle.x, 'under the bar')
    else assert.ok(x > left + across && y < middle.y && y + h > middle.y, 'right of the bar')
  })
}

test('the join keeps the full count until a send leaves it', async () => {
  const input = structuredClone(scene)
  input.story = storyOf(input, [...steps.slice(0, 2), { id: 'ready', phases: [['charging>meet']] }])
  const ready = await draw('ready', { input })
  assert.deepEqual(counts(ready), ['2 of 2 here'])
  assert.deepEqual(now(ready), [])
  const left = await draw(8400)
  assert.deepEqual(counts(left), [])
  assert.ok(left.some((s) => s.part === 'meet' && s.fill === '#36443e'))
})

test('the end ring turns blue at arrival and has no Now label', async () => {
  const ring = (items) => items.filter((s) => s.part === 'end of diagram' && s.box[2] === 18 && s.stroke)
    .map((s) => s.stroke)
  assert.deepEqual(ring(await draw(13199)), ['#36443e'])
  const end = await draw(13200)
  assert.deepEqual(ring(end), [blue])
  assert.deepEqual(now(end), [])
})

test('a step colors the links it has taken so far, including the ones still in flight', async () => {
  const links = async (time) => (await draw(time)).filter((s) => s.route && s.stroke === blue)
    .map((s) => s.route).sort()
  assert.deepEqual(await links(5000), ['check>split', 'placed>check', 'split>charging', 'split>packing'])
  assert.deepEqual(await links('ship'), [
    'charging>meet', 'meet>Shipping', 'start of Shipping 1>moving', 'start of Shipping 2>due',
  ])
})

test('only the starts used in this step turn blue', async () => {
  const starts = async (step) => (await draw(step))
    .filter((s) => s.part?.startsWith('start ') && s.fill === blue)
    .map((s) => s.part).sort()
  assert.deepEqual(await starts('place'), ['start of diagram'])
  assert.deepEqual(await starts('ship'), ['start of Shipping 1', 'start of Shipping 2'])
  assert.deepEqual(await starts('deliver'), [])
})

for (const layout of ['wide', 'compact']) {
  test(layout + ' shows the chosen step in the still inside an article', async () => {
    const input = { ...scene, story: { ...scene.story, poster: 6000 } }
    const poster = await draw(undefined, { layout, input })
    assert.deepEqual(now(poster), ['charging'])
    assert.deepEqual(counts(poster), ['1 of 2 here'])
  })

  test(layout + ' keeps names, outlines, routes and notes fixed as the order moves', async () => {
    const positions = async (step) => (await draw(step, { layout }))
      .filter((s) => s.route || (s.part && s.stroke) || (s.text && s.text !== 'Now' && !isCount(s)))
      .map((s) => [s.part, s.route, s.text, ...s.box])
    const first = await positions('place')
    assert.ok(first.length > 40)
    for (const step of ['prepare', 'ship', 'deliver']) assert.deepEqual(await positions(step), first, step)
  })
}
