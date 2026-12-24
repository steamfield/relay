/** Read both versions of a still sequence, using the hand-placed drawings without the layout engine. */
import assert from 'node:assert/strict'
import { after, test } from 'node:test'
import { fromHtml } from 'hast-util-from-html'
import { chromium } from 'playwright-core'
import { renderFigure, renderSvg } from '@steamfield/relay/render'
import { value } from './fixtures.mjs'
import { scene as branches } from './sequence-blocks-fixtures.mjs'
import { scene } from './sequence-fixtures.mjs'

const parse = (markup) => fromHtml(markup, { fragment: true })
const drawing = (s, layout = 'wide') => parse(value(renderSvg(s, { layout })))
const figure = (s) => parse(value(renderFigure(s, { instanceId: 'pay' })).replace(/<svg[\s\S]*?<\/svg>/g, ''))
const words = (node) => node.value ?? node.children.map(words).join('')
const find = (node, tag) => node.tagName === tag ? [node] : (node.children ?? []).flatMap((n) => find(n, tag))
const legend = (node) => node.properties?.dataLegend !== undefined
  ? find(node, 'text').map(words)
  : (node.children ?? []).flatMap(legend)

function inOrder(text, expected) {
  let start = 0
  for (const phrase of expected) {
    const at = text.indexOf(phrase, start)
    assert.ok(at >= 0, 'Expected ' + phrase + ' in ' + text.slice(start))
    start = at + phrase.length
  }
}

// Leave all branches empty, including the first, at the end of a conversation.
function block(kind, labels) {
  const s = structuredClone(scene)
  const branches = labels.map((text, i) => ({ key: 'branch-' + i, text, items: [] }))
  s.sequence.items.push({ type: 'block', key: 'item-1', kind, branches })
  for (const layout of Object.values(s.layouts)) {
    const { width, height, sequence } = layout
    sequence.frames = branches.map(({ key, text }, i) => ({
      id: key, x: 1, y: height + i * 68, w: width - 12, h: 48, level: 0,
      heading: { x: 15, y: height + i * 68 + 21, lines: text ? [text] : [] },
    }))
    layout.height += labels.length * 68
    for (const line of sequence.lines) line.bottom = layout.height
  }
  return s
}

for (const [kind, labels, expected] of [
  ['alt', ['yes', 'no'], ['Either yes', 'Or no']],
  ['alt', ['', '', ''], ['Choice 1', 'Choice 2', 'Otherwise']],
  ['opt', ['a gift'], ['Optional · a gift']],
  ['opt', [''], ['Optional']],
  ['loop', ['each card'], ['Repeats · each card']],
  ['loop', [''], ['Repeats']],
  ['par', ['pay', 'pack'], ['Together, 1 of 2 · pay', 'Together, 2 of 2 · pack']],
  ['par', ['', ''], ['Together, 1 of 2', 'Together, 2 of 2']],
  ['critical', ['save', 'full'], ['Must happen · save', 'If this happens · full']],
  ['critical', ['', ''], ['Must happen', 'If this happens']],
  ['break', ['too late'], ['May stop here · too late']],
  ['break', [''], ['May stop here']],
]) {
  test(kind + ' reads as ' + expected.join(' / ') + ' in the drawing and text versions', () => {
    const s = block(kind, labels)
    const svg = drawing(s)
    const headings = find(svg, 'text').map(words).filter((text) => expected.includes(text))
    assert.deepEqual(headings, expected)
    inOrder(words(find(svg, 'desc')[0]), expected)
    inOrder(words(figure(s)), expected)
  })
}

test('markup in a branch label stays literal in all three places', () => {
  const s = block('loop', ['<b>"A" & B</b>'])
  const svg = drawing(s)
  const expected = 'Repeats · <b>"A" & B</b>'
  assert.ok(find(svg, 'text').some((n) => words(n) === expected))
  assert.ok(words(find(svg, 'desc')[0]).includes(expected))
  assert.ok(words(figure(s)).includes(expected))
})

const nested = structuredClone(branches)
const note = { key: 'item-6', type: 'note', parts: ['payments'], side: 'over', text: 'Keep a copy' }
nested.sequence.items[2].branches[0].items.splice(1, 0, {
  type: 'block', key: 'item-4', kind: 'opt',
  branches: [{ key: 'item-5', text: 'receipt', items: [note] }],
})
for (const layout of Object.values(nested.layouts)) {
  const { sequence, routes } = layout
  layout.height += 100
  for (const line of sequence.lines) line.bottom = layout.height
  for (const route of routes.slice(3)) {
    for (const point of route.points) point.y += 100
    route.label.y += 100
  }
  const [first, last] = sequence.frames
  first.h += 100
  last.y += 100
  last.heading.y += 100
  const phone = !!sequence.names
  const x = phone ? 7 : 50
  const y = phone ? 256 : 278
  sequence.frames.splice(1, 0, {
    id: 'item-5', x, y, w: phone ? 308 : 620, h: 96, level: 1,
    heading: { x: x + 14, y: y + 21, lines: ['receipt'] },
  })
  sequence.notes = [
    { id: 'item-6', x: phone ? 103 : 300, y: y + 34, w: 120, h: 52, lines: ['Keep', 'a copy'] },
  ]
}

test('both branches keep their messages around the nested note', () => {
  const svg = drawing(nested)
  const labels = find(svg, 'text').map(words)
  for (const text of ['Approved', 'Paid', 'Declined', 'Optional · receipt'])
    assert.equal(labels.filter((label) => label === text).length, 1, text)
})

test('the text version nests a note under its own branch between messages', () => {
  const page = figure(nested)
  const expected = [
    'Either Approved', 'Card provider → Payments: Approved', 'Optional · receipt', 'Keep a copy',
    'Payments → Checkout: Paid', 'Or Declined', 'Card provider → Payments: Declined',
  ]
  inOrder(words(page), expected)
  inOrder(words(find(drawing(nested), 'desc')[0]), expected)
  const lists = (node) => ['ol', 'ul'].includes(node.tagName) ? [node] : (node.children ?? []).flatMap(lists)
  const contains = (node, phrase) => words(node).includes(phrase)
  const deeper = (list) => list.children.flatMap(lists)
  const all = (list) => [list, ...deeper(list).flatMap(all)]
  const approved = lists(page).flatMap(all).find((list) =>
    contains(list, 'Keep a copy') && contains(list, 'Paid') && !contains(list, 'Declined'),
  )
  assert.ok(approved)
  assert.ok(deeper(approved).some((list) => contains(list, 'Keep a copy') && !contains(list, 'Paid')))
})

test('a participant link follows even the last branch and keeps the quotes in its label', () => {
  const s = structuredClone(branches)
  s.sequence.links = [{ part: 'checkout', label: 'Say "hello"', href: 'https://example.org/help' }]
  const page = figure(s)
  inOrder(words(page), ['Card provider → Payments: Declined', 'Say "hello"'])
  const href = find(page, 'a').find((a) => words(a).includes('Say "hello"'))?.properties.href
  assert.ok(href === 'https://example.org/help' || words(page).includes('https://example.org/help'))
})

// Measure painted shapes in drawing coordinates, including any translations on their parents.
let browser
after(() => browser?.close())
async function marks(t, s, layout = 'wide', theme = 'light', probes = []) {
  const svg = value(renderSvg(s, { layout, theme }))
  browser ??= await chromium.launch()
  const page = await browser.newPage()
  t.after(() => page.close())
  await page.setContent(svg)
  return page.evaluate((probes) => {
    const origin = document.querySelector('svg').getBoundingClientRect()
    const shapes = document.querySelectorAll('rect, path, line, circle, text, polygon, polyline')
    return [...shapes].map((e, i) => {
      const style = getComputedStyle(e)
      const box = e.getBoundingClientRect()
      const baseline = e.tagName === 'text' && e.getNumberOfChars() ? e.getStartPositionOfChar(0) : null
      const start = baseline?.matrixTransform(e.getCTM())
      return {
        i, circle: e.tagName === 'circle', x: start?.x ?? box.x - origin.x, y: start?.y ?? box.y - origin.y,
        w: box.width, h: box.height, radius: parseFloat(style.rx), size: parseFloat(style.fontSize),
        text: e.textContent, ink: style.stroke !== 'none', fill: style.fill !== 'none',
        weight: parseFloat(style.strokeWidth), route: e.closest('[data-route]')?.dataset.route,
        hits: probes.map(([x, y]) => style.stroke !== 'none' && e instanceof SVGGeometryElement &&
          e.isPointInStroke(new DOMPoint(x, y).matrixTransform(e.getCTM().inverse()))),
      }
    })
  }, probes)
}

const rect = ({ x, y, w, h }) => [x, y, w, h]
for (const [layout, theme, outlines, grounds] of [
  ['wide', 'light', [[38, 192, 644, 142], [38, 354, 644, 92]], [[47, 201, 644, 142], [47, 363, 644, 92]]],
  ['compact', 'dark', [[1, 174, 320, 134], [1, 328, 320, 88]], [[7, 180, 320, 134], [7, 334, 320, 88]]],
]) {
  test('each ' + layout + ' branch has a complete hairline frame and its own offset ground', async (t) => {
    const drawn = await marks(t, branches, layout, theme)
    const frames = drawn.filter((e) => e.radius === 7)
    assert.deepEqual(frames.filter((e) => e.ink && e.weight === 1).map(rect), outlines)
    assert.deepEqual(frames.filter((e) => e.fill && !e.ink).map(rect), grounds)
    const bottom = outlines[0][1] + outlines[0][3]
    const gap = drawn.filter((e) => e.ink && e.w > 0 && e.y > bottom && e.y < outlines[1][1])
    assert.deepEqual(gap, [])
  })
}

test('the branch label covers the lifeline it crosses with 16 pixels of ground', async (t) => {
  const drawn = await marks(t, branches)
  const label = drawn.find((e) => e.text === 'Either Approved')
  const line = drawn.find((e) => e.x === 112 && e.w === 0 && e.y === 62)
  assert.ok(label && line)
  assert.deepEqual([label.x, label.y], [52, 213])
  assert.ok(drawn.some((e) => e.i > line.i && e.i < label.i && e.fill && e.h === 16 &&
    e.x <= 112 && e.x + e.w >= 112 && e.y < 213 && e.y + e.h > 213))
})

test('the nested branch adds an outline without another ground', async (t) => {
  const frames = (await marks(t, nested)).filter((e) => e.radius === 7)
  assert.deepEqual(frames.filter((e) => e.ink && e.w === 620).map(rect), [[50, 278, 620, 96]])
  assert.deepEqual(frames.filter((e) => e.fill).map(rect), [[47, 201, 644, 242], [47, 463, 644, 92]])
})

test('a folded note keeps both lines legible on a phone', async (t) => {
  const fold = [[211, 296], [217, 302], [217, 296]]
  const drawn = await marks(t, nested, 'compact', 'light', fold)
  const lines = drawn.filter((e) => ['Keep', 'a copy'].includes(e.text))
  assert.deepEqual(lines.map((e) => [e.text, e.x, e.y]), [['Keep', 115, 311], ['a copy', 115, 329]])
  assert.ok(lines.every((e) => e.size >= 12))
  assert.ok(drawn.some((e) => e.ink && e.x === 103 && e.y === 290 && e.w === 120 && e.h === 52))
  for (const i of fold.keys()) assert.ok(drawn.some((e) => e.hits[i]), 'fold at ' + fold[i])
})

test('nested rect grounds have no stroke and sit behind their messages, outermost first', async (t) => {
  const s = structuredClone(scene)
  const inner = { key: 'item-2', type: 'ground', items: s.sequence.items }
  s.sequence.items = [{ key: 'item-1', type: 'ground', items: [inner] }]
  for (const { width, height, sequence } of Object.values(s.layouts)) {
    sequence.grounds = [
      { id: 'item-1', x: 4, y: 64, w: width - 8, h: height - 68 },
      { id: 'item-2', x: 12, y: 78, w: width - 24, h: height - 90 },
    ]
  }
  const drawn = await marks(t, s)
  const grounds = drawn.filter((e) => e.radius === 4 && e.fill && !e.ink && e.w > 600)
  assert.deepEqual(grounds.map(rect), [[4, 64, 712, 278], [12, 78, 696, 256]])
  assert.ok(grounds[1].i < drawn.findIndex((e) => e.route === 'checkout>payments'))
  assert.ok(drawn.some((e) => e.text === 'Declined'))
})

const active = structuredClone(scene)
const busy = (key, part) => ({ key, type: 'busy', part, on: true })
for (const [i, central] of [[0, 'both'], [1, 'from'], [3, 'to']]) {
  active.sequence.items[i].central = central
  active.edges[i].ends = { from: 'arrow', to: 'arrow' }
}
active.sequence.items.splice(4, 0, busy('item-4', 'checkout'))
active.sequence.items.splice(2, 0, busy('item-3', 'payments'))
active.sequence.items.splice(1, 0, busy('item-1', 'checkout'), busy('item-2', 'payments'))
active.layouts.wide.sequence.bars = [
  { id: 'item-1', x: 108, y: 120, w: 8, h: 226 },
  { id: 'item-2', x: 356, y: 120, w: 8, h: 226 },
  { id: 'item-3', x: 360, y: 170, w: 8, h: 176 },
  { id: 'item-4', x: 112, y: 270, w: 8, h: 76 },
]
active.layouts.compact.sequence.bars = [
  { id: 'item-1', x: 49, y: 106, w: 8, h: 210 },
  { id: 'item-2', x: 159, y: 106, w: 8, h: 210 },
  { id: 'item-3', x: 163, y: 152, w: 8, h: 164 },
  { id: 'item-4', x: 53, y: 244, w: 8, h: 72 },
]

test('a circle marks just the ends with a central connection', async (t) => {
  const drawn = await marks(t, active)
  const centers = drawn.filter((e) => e.circle).map((e) => [e.x + e.w / 2, e.y + e.h / 2])
  const marked = centers.filter(([, y]) => [120, 170, 270].includes(y))
  assert.deepEqual(marked.sort(), [[112, 120], [112, 270], [360, 120], [360, 170]])
})

test('nested busy bars are visible on their own lines', async (t) => {
  const bars = (await marks(t, active)).filter((e) => e.w === 8 && e.ink && e.fill && e.h > 50)
  assert.deepEqual(bars.map(rect).sort(([a], [b]) => a - b), [
    [108, 120, 8, 226], [112, 270, 8, 76], [356, 120, 8, 226], [360, 170, 8, 176],
  ])
})

test('several bars add just one busy entry to the legend', () => {
  assert.deepEqual(legend(drawing(active, 'compact')).sort(), ['busy', 'message', 'reply'])
})

const printer = structuredClone(scene)
printer.nodes[1].label = 'Printer'
printer.sequence.items.unshift({ key: 'item-1', type: 'create', part: 'payments' })
printer.sequence.items.splice(5, 0, { key: 'item-2', type: 'end', part: 'payments' })
for (const { routes, boxes, sequence } of Object.values(printer.layouts)) {
  const box = boxes[1]
  box.lines = ['Printer']
  // Small names hang under their message, which ends where the line starts.
  const small = !!sequence.names
  box.y = small ? 115 : 96
  Object.assign(sequence.lines[1], small ? { top: 106, bottom: 290 } : { top: 144, bottom: 320 })
  const { x, bottom } = sequence.lines[1]
  sequence.lines[1].ended = { x: x + 14, y: bottom + 4, lines: ['Printer ends'] }
  if (small) continue
  routes[0].points[1].x = box.x
  routes[0].distances[1] = box.x - routes[0].points[0].x
  routes[0].label.x = 196
}

test('a created name appears at its first message and the line starts beneath it', async (t) => {
  const drawn = await marks(t, printer)
  assert.equal(drawn.filter((e) => e.text === 'Printer').length, 1)
  assert.ok(drawn.some((e) => e.text === 'Printer' && e.y > 96 && e.y < 144))
  assert.ok(drawn.some((e) => e.x === 360 && e.y === 144 && e.w === 0 && e.h === 176))
})

test('a 12 pixel cross ends the line with the participant’s name 14 pixels to its right', async (t) => {
  const ends = [[354, 314], [366, 326], [354, 326], [366, 314], [360, 320]]
  const drawn = await marks(t, printer, 'wide', 'light', ends)
  const cross = drawn.filter((e) => e.x === 354 && e.y === 314 && e.w === 12 && e.h === 12)
  for (const i of ends.keys()) assert.ok(cross.some((e) => e.hits[i]), 'cross at ' + ends[i])
  assert.deepEqual(drawn.filter((e) => e.text === 'Printer ends').map((e) => e.x), [374])
})

const boxed = structuredClone(scene)
const { wide, compact } = boxed.layouts
boxed.nodes.push({ ...boxed.nodes[0], id: 'shop', label: 'Shop' })
wide.width = 968
wide.boxes.push({ ...wide.boxes[0], id: 'shop', x: 776, lines: ['Shop'] })
wide.sequence.lines.push({ part: 'shop', x: 856, top: 88, bottom: 346 })
for (const box of wide.boxes) box.y = 40
for (const line of wide.sequence.lines) line.top = 88
compact.sequence.names = 'staggered'
compact.boxes.push({ ...compact.boxes[0], id: 'shop', lines: ['Shop'] })
compact.sequence.lines.push({ part: 'shop', x: 280, bottom: 316 })
for (const [i, x] of [46, 124, 202, 280].entries()) {
  const y = i % 2 ? 52 : 2
  Object.assign(compact.boxes[i], { x: x - 44, y, w: 88 })
  Object.assign(compact.sequence.lines[i], { x, top: y + 46 })
}
for (const [i, edge] of boxed.edges.entries()) {
  const x = (id) => compact.sequence.lines.find((l) => l.part === id).x
  const route = compact.routes[i]
  route.points[0].x = x(edge.from)
  route.points[1].x = x(edge.to)
  route.distances[1] = 78
  route.label.x = (x(edge.from) + x(edge.to)) / 2
}
for (const [id, nodes, x, small] of [
  ['box-1', ['checkout', 'payments'], 24, 1],
  ['box-2', ['bank', 'shop'], 520, 157],
]) {
  for (const node of boxed.nodes) if (nodes.includes(node.id)) node.group = id
  boxed.groups.push({ id, nodes, label: 'Team', inside: null })
  wide.groups.push({ id, x, y: 12, w: 430, h: 92, headingX: x + 14, headingY: 17, headingWidth: 40 })
  compact.groups.push({ id, x: small, y: 0, w: 170, h: 100, headingX: small, headingY: 0, headingWidth: 40 })
}

test('boxes with the same label frame only their own names', async (t) => {
  const drawn = await marks(t, boxed)
  const frames = drawn.filter((e) => e.radius === 7 && e.ink)
  assert.deepEqual(frames.map(rect), [[24, 12, 430, 92], [520, 12, 430, 92]])
  assert.equal(drawn.filter((e) => e.text === 'Team').length, 2)
})

test('a staggered phone lists box members in the legend instead of framing the names', async (t) => {
  const key = legend(drawing(boxed, 'compact')).join(' ')
  inOrder(key, ['Team', 'Checkout', 'Payments', 'Team', 'Card provider', 'Shop'])
  assert.ok(!(await marks(t, boxed, 'compact')).some((e) => e.radius === 7 && e.ink))
})

test('an unnamed box keeps its frame and gets a name only in the text version', async (t) => {
  const s = structuredClone(boxed)
  s.groups[0].label = ''
  for (const layout of Object.values(s.layouts)) layout.groups[0].headingWidth = 0
  const drawn = await marks(t, s)
  assert.ok(drawn.some((e) => e.ink && e.radius === 7 && e.x === 24 && e.w === 430))
  assert.ok(!drawn.some((e) => e.text === 'Unnamed group' || e.text === 'box-1'))
  inOrder(words(figure(s)), ['Unnamed group', 'Checkout', 'Payments'])
})
