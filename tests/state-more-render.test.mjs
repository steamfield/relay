/** What an order doing two things at once looks and sounds like, independent of the payload reader. */
import assert from 'node:assert/strict'
import { after, before, test } from 'node:test'
import { chromium } from 'playwright-core'
import { renderFigure } from '@steamfield/relay/render'
import { outcome } from '@steamfield/relay/story'
import { contentsOf } from '../dist/parts.js'
import { describe, relations } from '../dist/render/description.js'
import { drawing } from '../dist/render/drawing.js'
import { allPrints } from '../dist/render/prints/all.js'
import { types } from '../dist/render/svg.js'
import { value } from './fixtures.mjs'
import { scene as shop } from './nested-fixtures.mjs'
import { toHex } from './palettes.mjs'
import { scene as simple } from './state-fixtures.mjs'
import { scene } from './state-regions-fixtures.mjs'

let browser, page
before(async () => {
  browser = await chromium.launch()
  page = await browser.newPage()
})
after(() => browser?.close())

const poster = (view) => value(outcome(view))

/** Read the shapes where the reader sees them, including any translations on their parents. */
async function draw(view, layout = 'wide', mode = 'light') {
  const svg = drawing(types, allPrints, view, poster(view), layout, mode)
  await page.setContent('<!doctype html><body style="margin:0">' + svg)
  const { shapes, words } = await page.evaluate(() => {
    const all = (selector) => [...document.querySelectorAll(selector)]
    const owner = (e) => ({
      node: e.closest('[data-node]')?.dataset.node,
      group: e.closest('[data-group]')?.dataset.group,
      legend: !!e.closest('[data-legend]'),
    })
    const shapes = all('svg *').filter((e) => e instanceof SVGGeometryElement).map((e) => {
      const { x, y, width, height } = e.getBoundingClientRect()
      const style = getComputedStyle(e)
      return {
        ...owner(e), x, y, w: width, h: height, radius: e.rx?.baseVal.value,
        fill: style.fill, stroke: style.stroke, weight: parseFloat(style.strokeWidth),
        dash: style.strokeDasharray, cap: style.strokeLinecap,
        ends: [style.markerStart, style.markerEnd],
        link: !!e.closest('[data-route], [data-terminal]'),
      }
    })
    const words = all('text').map((e) => {
      const { x, y } = new DOMPoint(e.x.baseVal[0].value, e.y.baseVal[0].value).matrixTransform(e.getCTM())
      return { ...owner(e), x, y, text: e.textContent, fill: getComputedStyle(e).fill }
    })
    return { shapes, words }
  })
  for (const item of [...shapes, ...words]) item.fill = toHex(item.fill)
  for (const shape of shapes) shape.stroke = toHex(shape.stroke)
  return { shapes, words }
}

const bounds = ({ x, y, w, h }) => [x, y, w, h]
const position = ({ text, x, y }) => [text, x, y]

for (const { layout, mode, regions, border, ground, tint, gap, connectors } of [
  {
    layout: 'wide', mode: 'light', border: '#7b8983', tint: '#e4ece8',
    regions: [
      [[572, 62, 452, 92], ['Together, 1 of 2', 584, 81]],
      [[572, 166, 452, 92], ['Together, 2 of 2', 584, 185]],
    ],
    ground: [569, 33, 476, 246, '#e6e9ff'], gap: [154, 166],
    connectors: [[122, 114, 0, 28], [724, 366, 61, 0]],
  },
  {
    layout: 'compact', mode: 'dark', border: '#71857c', tint: '#30433c',
    regions: [
      [[10, 390, 258, 214], ['Together, 1 of 2', 22, 409]],
      [[10, 616, 258, 214], ['Together, 2 of 2', 22, 635]],
    ],
    ground: [8, 362, 274, 484, '#22294a'], gap: [604, 616],
    connectors: [[174, 70, 20, 0], [178, 918, 16, 0]],
  },
]) {
  test(layout + ' gives each region a labeled, rounded outline and no ground', async () => {
    const { shapes, words } = await draw(scene, layout, mode)
    for (const [i, [box, label]] of regions.entries()) {
      const id = 'Shipping region ' + (i + 1)
      const frame = shapes.filter((s) => s.group === id && (s.fill || s.stroke))
      assert.deepEqual(frame.map(bounds), [box])
      const [edge] = frame
      assert.deepEqual([edge.radius, edge.stroke, edge.fill, edge.dash], [7, border, undefined, 'none'])
      assert.deepEqual(words.filter((w) => w.group === id).map(position), [label])
    }
  })

  test(layout + ' leaves clear space between the two outlines without a divider', async () => {
    const { shapes } = await draw(scene, layout, mode)
    const [top, bottom] = gap
    const [left, , width] = regions[0][0]
    const inGap = shapes.filter((s) => s.y >= top && s.y + s.h <= bottom &&
      s.x < left + width && s.x + s.w > left)
    assert.deepEqual(inGap, [])
  })

  test(layout + ' offsets the work ground even when the regions hold colored states and marks', async () => {
    const order = structuredClone(scene)
    for (const node of order.nodes)
      if (node.group && !node.mark) node.paint = { fill: { light: '#ffb0d5', dark: '#8c3768' } }
    const { shapes } = await draw(order, layout, mode)
    const grounds = shapes.filter((s) => s.group === 'Shipping' && s.fill)
    assert.deepEqual(grounds.map((s) => [...bounds(s), s.fill]), [ground])
  })

  test(layout + ' draws both notes on tinted paper with their full text', async () => {
    const { shapes, words } = await draw(scene, layout, mode)
    const notes = ['note 1', 'note 2'].map((node) => {
      const paper = shapes.find((s) => s.node === node && s.fill)
      const text = words.filter((w) => w.node === node).map((w) => w.text).join(' ')
      return [paper?.fill, text, paper && bounds(paper)]
    })
    assert.deepEqual(notes, [
      [tint, 'Can still be cancelled for free', layout === 'wide' ? [56, 62, 136, 52] : [194, 28, 128, 70]],
      [tint, 'Can be returned for 30 days', layout === 'wide' ? [590, 340, 134, 52] : [194, 883, 98, 70]],
    ])
  })

  test(layout + ' joins notes to states with dotted lines without ends or route IDs', async () => {
    const { shapes } = await draw(scene, layout, mode)
    const dotted = shapes.filter((s) => s.dash !== 'none').sort((a, b) => a.y - b.y)
    assert.deepEqual(dotted.map(bounds), connectors)
    for (const line of dotted) {
      assert.ok(line.stroke)
      assert.deepEqual([line.weight, line.dash, line.cap], [1.5, '4px, 5px', 'round'])
      assert.equal(line.link, false)
      assert.deepEqual(line.ends, ['none', 'none'])
      // Relay can draw ends as separate shapes. Nothing else should occupy the gap.
      const extras = shapes.filter((s) => s !== line && (line.w
        ? s.x >= line.x && s.x + s.w <= line.x + line.w && s.y <= line.y && s.y + s.h >= line.y
        : s.y >= line.y && s.y + s.h <= line.y + line.h && s.x <= line.x && s.x + s.w >= line.x))
      assert.deepEqual(extras, [])
    }
  })
}

test('the phone offset is six pixels even when Shipping has no regions', async () => {
  const { shapes } = await draw(simple, 'compact')
  const grounds = shapes.filter((s) => s.group === 'Shipping' && s.fill)
  assert.deepEqual(grounds.map(bounds), [[8, 245, 250, 142]])
})

/** Keep just Shipping, with Delivered and its note in a third region below the other two. */
function threeRegions() {
  const order = structuredClone(scene)
  const wide = order.layouts.wide
  const id = 'Shipping region 3'
  const nodes = ['delivered', 'note 2']
  for (const node of order.nodes) if (nodes.includes(node.id)) node.group = id
  order.nodes = order.nodes.filter((n) => n.group)
  const kept = new Set(order.nodes.map((n) => n.id))
  order.edges = order.edges.filter((e) => kept.has(e.from) && kept.has(e.to))
  wide.boxes = wide.boxes.filter((b) => kept.has(b.id))
  wide.routes = wide.routes.filter((r) => order.edges.some((e) => e.id === r.key))
  for (const group of order.groups.slice(1)) {
    group.region.count = 3
    group.label = group.label.replace('of 2', 'of 3')
  }
  order.groups.push({
    id, nodes, label: 'Together, 3 of 3', parent: 'Shipping', region: { index: 3, count: 3 }, inside: null,
  })
  wide.groups[0].h = 392
  wide.groups.push({ id, x: 572, y: 270, w: 452, h: 134, headingX: 584, headingY: 289, headingWidth: 106 })
  return { ...order, layouts: { wide, compact: wide } }
}

test('a third region with a note keeps the shared work ground and has its own heading', async () => {
  const { shapes, words } = await draw(threeRegions())
  assert.deepEqual(words.filter((w) => w.text.startsWith('Together')).map(position), [
    ['Together, 1 of 3', 584, 81], ['Together, 2 of 3', 584, 185], ['Together, 3 of 3', 584, 289],
  ])
  assert.deepEqual(shapes.filter((s) => s.group && s.fill).map((s) => s.fill), ['#e6e9ff'])
})

test('the map draws the five kinds of marks without printing their names', async () => {
  const { shapes, words } = await draw(scene)
  for (const id of ['start of Shipping 1', 'start of Shipping 2', 'end of diagram', 'check', 'split', 'meet'])
    assert.ok(shapes.some((s) => s.node === id), id)
  assert.deepEqual(words.filter((w) => !w.legend && /\b(Start|End|Choice|Split|Join)\b/.test(w.text)), [])
})

test('the legend shows one line becoming two at the split and two becoming one at the join', async () => {
  await draw(scene)
  const samples = await page.locator('[data-legend] text').evaluateAll((labels) => {
    const result = {}
    for (const label of labels) {
      if (!['all of them start', 'waits for all of them'].includes(label.textContent)) continue
      const shapes = [...label.parentElement.querySelectorAll('*')]
        .filter((e) => e instanceof SVGGeometryElement)
      const bar = shapes.find((e) => {
        const { width, height } = e.getBoundingClientRect()
        return height > width && getComputedStyle(e).fill !== 'none'
      })
      if (!bar) continue
      const { x, y, width, height } = bar.getBoundingClientRect()
      // Count strokes to either side in page coordinates, even if the symbol is mirrored or one path.
      result[label.textContent] = [-8, 8].map((dx) => {
        let count = 0, previous = false
        for (let row = 0; row <= height; row++) {
          const p = new DOMPoint(x + width / 2 + dx, y + row)
          const hit = shapes.some((e) => e.isPointInStroke(p.matrixTransform(e.getScreenCTM().inverse())))
          if (hit && !previous) count++
          previous = hit
        }
        return count
      })
    }
    return result
  })
  assert.deepEqual(samples, { 'all of them start': [1, 2], 'waits for all of them': [2, 1] })
})

const paint = {
  fill: { light: '#f4a6a0', dark: '#532d33' },
  line: { light: '#893939', dark: '#ffaaaa' },
  text: { light: '#511212', dark: '#fffafa' },
}

function painted() {
  const order = structuredClone(scene)
  order.nodes[0].paint = paint
  order.groups[0].paint = { ...paint, fill: { light: '#ffecec', dark: '#381e22' } }
  order.legend = [{ label: 'Can cancel', paint: { fill: paint.fill, line: paint.line } }]
  return order
}

for (const [mode, fill, line, ink, ground] of [
  ['light', '#f4a6a0', '#893939', '#511212', '#ffecec'],
  ['dark', '#532d33', '#ffaaaa', '#fffafa', '#381e22'],
]) {
  for (const [kind, id, color] of [['node', 'placed', fill], ['group', 'Shipping', ground]]) {
    test(mode + ' uses the author’s fill, outline and lettering on ' + id, async () => {
      const { shapes, words } = await draw(painted(), 'wide', mode)
      const part = shapes.filter((s) => s[kind] === id)
      assert.ok(part.some((s) => s.fill === color), color)
      assert.deepEqual(part.filter((s) => s.stroke).map((s) => s.stroke), [line])
      assert.deepEqual(words.filter((w) => w[kind] === id).map((w) => w.fill), [ink])
    })
  }

  test(mode + ' adds the author’s swatch and explanation beside the mark key', async () => {
    const { shapes, words } = await draw(painted(), 'wide', mode)
    const key = shapes.filter((s) => s.legend)
    assert.ok(key.some((s) => s.fill === fill), fill)
    assert.ok(key.some((s) => s.stroke === line), line)
    const labels = words.filter((w) => w.legend).map((w) => w.text)
    assert.equal(labels.filter((label) => label === 'Can cancel').length, 1)
    assert.ok(labels.includes('waits for all of them'))
  })
}

test('a linked state opens the same address from its name and the text version', async () => {
  const order = structuredClone(scene)
  order.nodes[0].href = 'https://shop.example/order?ref=23&view=details'
  await draw(order)
  await page.evaluate((html) => document.body.insertAdjacentHTML('beforeend', html), relations(order))
  const links = await page.locator('a').evaluateAll((items) =>
    items.map((a) => [!!a.closest('svg'), a.textContent, a.getAttribute('href')]))
  assert.deepEqual(links, [
    [true, 'Placed', 'https://shop.example/order?ref=23&view=details'],
    [false, 'Placed', 'https://shop.example/order?ref=23&view=details'],
  ])
  const text = describe(order, poster(order)).description
  assert.ok(text.includes('Placed (https://shop.example/order?ref=23&view=details)'), text)
})

/** The standalone SVG description and the part of a figure's caption that lists its contents. */
function accounts(view) {
  const caption = relations(view).replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim()
  return [describe(view, poster(view)).description, caption]
}

test('Shipping says which states run at once and keeps each pair in its own region', () => {
  for (const text of accounts(scene)) {
    assert.match(text, /Shipping holds (two|2) things at once/i)
    const [first, second] = text.split(/In the second:/i)
    assert.match(first, /In the first:.*On its way.*At the door/i)
    assert.doesNotMatch(first, /Invoice/)
    assert.match(second, /^\W*Invoice due.*Invoice sent/)
  }
})

test('each note follows its state once, even when both notes come last in the source', () => {
  for (const text of accounts(scene)) {
    assert.match(text, /Placed\W+Note: Can still be cancelled for free\W+Charging/)
    assert.match(text, /Delivered\W+Note: Can be returned for 30 days/)
    assert.equal(text.split('Can still be cancelled for free').length, 2)
    assert.equal(text.split('Can be returned for 30 days').length, 2)
  }
})

test('a note on Shipping comes before the states it holds', () => {
  const order = structuredClone(simple)
  order.nodes.push({
    ...scene.nodes.at(-1), id: 'note 1', group: 'Shipping', attached: 'Shipping', label: 'Allow three days',
  })
  order.groups[0].nodes.push('note 1')
  for (const text of accounts(order)) {
    assert.match(text, /Shipping\W+Note: Allow three days\W+Packing/)
    assert.equal(text.split('Allow three days').length, 2)
  }
})

test('a note and a mark before the first state cannot supply the fallback title', () => {
  const order = structuredClone(scene)
  const first = new Set(['start of diagram', 'note 1'])
  order.nodes.sort((a, b) => Number(first.has(b.id)) - Number(first.has(a.id)))
  assert.equal(describe(order, poster(order)).title, 'Placed · Charging · Packing')
})

test('a group opening the order counts nine states, omitting notes, marks and groups', () => {
  const outer = structuredClone(shop)
  outer.groups[0].inside = contentsOf(scene)
  for (const text of accounts(outer)) assert.match(text, /Backend · 9 states/)
})

for (const [kind, view, first, second] of [
  ['state diagram', scene, 'Placed', 'Charging'],
  ['flowchart', shop, 'Shop', 'API'],
]) {
  test('a ' + kind + ' prefers the screen reader title and introduces the parts with its description', () => {
    const accessible = { title: 'Order progress', description: 'Follow a purchase.' }
    const order = { ...view, title: 'Shop orders', accessible }
    assert.equal(describe(order, poster(order)).title, 'Order progress')
    assert.match(value(renderFigure(order, { instanceId: 'order' })), /role="region" aria-label="Order progress"/)
    for (const text of accounts(order)) {
      assert.ok(text.startsWith('Follow a purchase.'), text)
      assert.ok(text.indexOf(first) > 0 && text.indexOf(second) > text.indexOf(first), text)
    }
  })
}
