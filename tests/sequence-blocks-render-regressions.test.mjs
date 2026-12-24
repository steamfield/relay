/** Smaller things a reader sees and hears where blocks, crosses and circles meet messages and names. */
import assert from 'node:assert/strict'
import { after, before, test } from 'node:test'
import { chromium } from 'playwright-core'
import { validateScene } from '@steamfield/relay/payload'
import { renderSvg } from '@steamfield/relay/render'
import { value } from './fixtures.mjs'
import { scene as branches } from './sequence-blocks-fixtures.mjs'
import { scene } from './sequence-fixtures.mjs'

let browser
before(async () => (browser = await chromium.launch()))
after(() => browser?.close())

function changed(original, change) {
  const copy = structuredClone(original)
  change(copy)
  return copy
}
const layouts = (s) => Object.values(s.layouts)
const spoken = (s) => value(renderSvg(s)).match(/<desc [^>]*>(.*?)<\/desc>/)[1].replaceAll('&quot;', '"')

/** Runs a function in a page that holds one drawing. */
async function look(t, s, layout, read) {
  const page = await browser.newPage()
  t.after(() => page.close())
  await page.setContent(value(renderSvg(s, { layout })))
  return page.evaluate(read)
}

test('text covers the lines behind it in the color it lies on', async (t) => {
  const halos = await look(t, branches, 'wide', () =>
    ['Pay for order', 'Paid'].map((words) =>
      [...document.querySelectorAll('text')].find((e) => e.textContent === words).getAttribute('stroke'),
    ))
  assert.deepEqual(halos, ['#ffffff', '#e6e9ff'])
})

test('a ground inside another has a different color', async (t) => {
  const grounds = changed(scene, (s) => {
    const inner = { type: 'ground', key: 'item-2', items: s.sequence.items }
    s.sequence.items = [{ type: 'ground', key: 'item-1', items: [inner] }]
    for (const { sequence, width } of layouts(s))
      sequence.grounds = [
        { id: 'item-1', x: 4, y: 70, w: width - 8, h: 240 },
        { id: 'item-2', x: 12, y: 80, w: width - 24, h: 220 },
      ]
  })
  const fills = await look(t, grounds, 'wide', () =>
    [...document.querySelectorAll('rect[rx="4"][height="240"], rect[rx="4"][height="220"]')].map((e) =>
      e.getAttribute('fill'),
    ))
  assert.deepEqual(fills, ['#e4ece8', '#ffffff'])
})

/** The first message creates Payments and the last one ends it. The names repeat at the bottom. */
const printer = changed(scene, (s) => {
  const { items } = s.sequence
  items.splice(4, 0, { type: 'end', key: 'item-2', part: 'payments' })
  items.unshift({ type: 'create', key: 'item-1', part: 'payments' })
  for (const layout of layouts(s)) {
    const { boxes, routes, sequence } = layout
    const [box, line] = [boxes[1], sequence.lines[1]]
    const { points, distances } = routes[0]
    const [{ x, y }] = points
    // A small name hangs under its message, which ends where the line starts.
    box.y = sequence.names ? y + 9 : y - box.h / 2
    points[1].x = sequence.names ? line.x : box.x
    distances[1] = points[1].x - x
    const bottom = routes[4].points[0].y
    Object.assign(line, { top: sequence.names ? y : box.y + box.h, bottom, ended: { x: line.x + 14, y: bottom + 4, lines: ['Payments ends'] } })
    sequence.repeat = layout.height
    layout.height += 48
  }
})

test('the names at the bottom leave out one that a message created', async (t) => {
  const running = changed(printer, (s) => {
    s.sequence.items = s.sequence.items.filter((item) => item.type !== 'end')
    for (const { sequence } of layouts(s)) delete sequence.lines[1].ended
  })
  for (const layout of ['wide', 'compact']) {
    const names = await look(t, running, layout, () => document.querySelector('[aria-hidden]').textContent)
    assert.equal(names, { wide: 'CheckoutCard provider', compact: 'CheckoutCardprovider' }[layout])
  }
})

test('the names at the bottom leave out one whose line has ended', async (t) => {
  const ended = changed(printer, (s) => {
    s.sequence.items.shift()
    for (const { boxes, routes, sequence } of layouts(s)) {
      const { x } = sequence.lines[1]
      boxes[1].y = boxes[0].y
      sequence.lines[1].top = sequence.lines[0].top
      routes[0].points[1].x = x
      routes[0].distances[1] = x - routes[0].points[0].x
    }
  })
  const names = await look(t, ended, 'wide', () => document.querySelector('[aria-hidden]').textContent)
  assert.equal(names, 'CheckoutCard provider')
})

test('an arrow stops beside a cross and at the edge of a circle, so its head can be seen', async (t) => {
  const circled = changed(printer, (s) => (s.sequence.items.find((i) => i.key === 'payments>bank').central = 'to'))
  const tips = await look(t, circled, 'wide', () =>
    ['bank>payments#2', 'payments>bank'].map((key) => {
      const head = document.querySelector(`[data-terminal="${key}"] path`).getBoundingClientRect()
      const origin = document.querySelector('svg').getBoundingClientRect().x
      return [head.left - origin, head.right - origin]
    }))
  assert.equal(tips[0][0], 370)
  assert.equal(tips[1][1], 603.5)
})

test('the text version says that a participant ends after the message that ends it', () => {
  assert.match(spoken(printer), /Card provider → Payments: Declined\. Payments ends$/)
})

test('the text version keeps what a branch holds apart from what follows it', () => {
  const linked = changed(branches, (s) => {
    s.sequence.links = [{ part: 'bank', label: 'Say "hello"', href: 'https://example.org/help' }]
  })
  assert.match(
    spoken(linked),
    /Or Declined \(Card provider → Payments: Declined\)\. Card provider: Say "hello" \(https:\/\/example\.org\/help\)$/,
  )
})

test('the text version says when a participant is busy and where a circle is', () => {
  const busy = changed(scene, (s) => {
    s.sequence.items[0].central = 'to'
    s.sequence.items.splice(1, 0, { type: 'busy', key: 'item-1', part: 'payments', on: true })
    s.sequence.items.push({ type: 'busy', key: 'item-2', part: 'payments', on: false })
    for (const { sequence, routes } of layouts(s))
      sequence.bars = [{ id: 'item-1', x: sequence.lines[1].x - 4, y: routes[0].points[0].y, w: 8, h: 200 }]
  })
  const words = spoken(busy)
  assert.match(words, /Checkout → Payments · circle at Payments: Pay for order\. Payments is busy\. Payments → /)
  assert.match(words, /Payments is no longer busy$/)
})

test('a long list of box members wraps inside a phone, above the rest of the legend', async (t) => {
  const boxed = changed(scene, (s) => {
    s.nodes[0].label = 'W'.repeat(40)
    for (const { boxes } of layouts(s)) boxes[0].lines = [s.nodes[0].label]
    for (const node of s.nodes) node.group = 'ours'
    s.groups = [{ id: 'ours', label: 'Everything that we run', nodes: s.nodes.map((n) => n.id), inside: null }]
    for (const layout of layouts(s))
      layout.groups = [{ id: 'ours', x: 0, y: 0, w: 320, h: 70, headingX: 14, headingY: 5, headingWidth: 150 }]
    s.layouts.compact.sequence.names = 'staggered'
  })
  const { rows, height } = await look(t, boxed, 'compact', () => ({
    height: document.querySelector('svg').getBoundingClientRect().height,
    rows: [...document.querySelectorAll('[data-legend] text')].map((e) => {
      const { right, bottom } = e.getBoundingClientRect()
      const origin = document.querySelector('svg').getBoundingClientRect()
      return { text: e.textContent, right: right - origin.x, bottom: bottom - origin.y }
    }),
  }))
  const text = rows.map((row) => row.text).join('')
  assert.equal(text.replaceAll(' ', ''), 'Everythingthatwerun:' + 'W'.repeat(40) + ',Payments,Cardprovidermessagereply')
  assert.ok(rows.every(({ right, bottom }) => right <= 328 && bottom <= height))
})

/** One message creates Payments and is also the last to reach it. */
const brief = changed(printer, (s) => {
  const [create, pay, ...rest] = s.sequence.items
  const end = rest.find((item) => item.type === 'end')
  s.edges = [s.edges[0]]
  s.sequence.items = [create, end, pay]
  for (const { routes, boxes, sequence } of layouts(s)) {
    routes.length = 1
    const line = sequence.lines[1]
    line.bottom = boxes[1].y + boxes[1].h + 12
    line.ended.y = line.bottom + 4
  }
})

test('a participant can be created and ended by one message, with its cross under its name', () => {
  assert.deepEqual(value(validateScene(brief)), brief)
})
test('a scene refuses a cross further down than the name it ends', () => {
  const lower = changed(brief, (s) => s.layouts.wide.sequence.lines[1].bottom++)
  assert.equal(validateScene(lower).ok, false)
})
test('a scene refuses a repeated row that a name in the first row runs out of', () => {
  const low = changed(printer, (s) => s.layouts.wide.sequence.repeat++)
  assert.equal(value(validateScene(printer)).nodes.length, 3)
  assert.equal(validateScene(low).ok, false)
})
