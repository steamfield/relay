/** What readers see and hear about the shop's classes, independently of scene validation. */
import assert from 'node:assert/strict'
import { after, before, test } from 'node:test'
import { chromium } from 'playwright-core'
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

async function accounts(view) {
  await page.setContent(relations(view))
  const caption = await page.locator('body').innerText()
  return [describe(view, value(outcome(view))).description, caption.replace(/\s+/g, ' ').trim()]
}

async function draw(view = scene, layout = 'wide', mode = 'light') {
  const svg = drawing(types, allPrints, view, value(outcome(view)), layout, mode)
  await page.setContent('<!doctype html><body style="margin:0">' + svg)
  const result = await page.evaluate(() => {
    const read = (e) => {
      const { x, y, width: w, height: h } = e.getBoundingClientRect()
      const style = getComputedStyle(e)
      const node = e.closest('[data-node]')?.dataset.node
      const legend = !!e.closest('[data-legend]')
      const item = { node, legend, x, y, w, h, fill: style.fill, stroke: style.stroke }
      if (e instanceof SVGGeometryElement) {
        const on = (a, b) => e.isPointInStroke(new DOMPoint(a, b).matrixTransform(e.getCTM().inverse()))
        // Distinguish a triangle's closed back, a diamond's two tips and an arrow's open back.
        return {
          ...item, dash: style.strokeDasharray, length: e.getTotalLength(),
          left: on(x, y + h / 2), right: on(x + w, y + h / 2),
          top: on(x + w / 2, y), corner: on(x, y),
        }
      }
      const link = 'a, [role="link"]'
      return {
        ...item, text: e.textContent, size: parseFloat(style.fontSize), style: style.fontStyle,
        decoration: style.textDecorationLine, link: !!(e.closest(link) || e.querySelector(link)),
      }
    }
    const shapes = [...document.querySelectorAll('svg *')].filter((e) => e instanceof SVGGeometryElement)
    return { shapes: shapes.map(read), words: [...document.querySelectorAll('text')].map(read),
      paper: read(document.querySelector('svg')) }
  })
  for (const item of [...result.shapes, ...result.words]) {
    item.fill = toHex(item.fill)
    item.stroke = toHex(item.stroke)
  }
  return result
}

const bounds = ({ x, y, w, h }) => [x, y, w, h]
const text = (word) => word.text
const outside = (item) => !item.node && !item.legend
const legend = ({ words }) => words.filter((w) => w.legend).sort((a, b) => a.y - b.y || a.x - b.x)
const entry = (w) => w.style === 'italic' ? 'italic' : w.decoration === 'underline' ? 'underline' : w.text

for (const [mode, tint] of [['light', '#e4ece8'], ['dark', '#30433c']]) {
  test(mode + ' methods share one inset plate without an outline or a rule above it', async () => {
    const { shapes } = await draw(shop([1, 2]), 'wide', mode)
    // Include a rule even if drawn outside the class group, and a class with no fields.
    const inside = shapes.filter((s) => s.y > 14 && s.y < 182 && s.x >= 14 && s.x + s.w <= 659)
    assert.deepEqual(inside.map((s) => [...bounds(s), s.fill, s.stroke]).sort(), [
      [20, 69, 218, 53, tint, undefined], [435, 101, 218, 75, tint, undefined],
    ].sort())
  })
}

test('each visibility has its own mark before the member, including a minus for private', async () => {
  const view = shop([4, 1])
  view.nodes[1].sections[0].rows[1].visibility = 'package'
  const { words } = await draw(view)
  const pairs = ['name', 'email', 'number', 'status', 'add(line)'].map((name) => {
    const member = words.find((w) => w.text === name)
    const mark = words.find((w) => w.node === member.node && w.x < member.x && w.y === member.y)
    return [mark.text, mark.fill, member.x - mark.x, member.size]
  })
  assert.deepEqual(pairs, [
    ['+', '#52605b', 15, 13], ['#', '#52605b', 15, 13], ['−', '#52605b', 15, 13],
    ['~', '#52605b', 15, 13], ['+', '#52605b', 15, 13],
  ])
})

test('only abstract names are italic and only static names are underlined, in ordinary ink', async () => {
  const { words } = await draw()
  const styled = words.filter((w) => w.node && (w.style !== 'normal' || w.decoration !== 'none'))
  assert.deepEqual(styled.map((w) => [w.node, w.text, w.style, w.decoration, w.fill, w.link]).sort(), [
    ['Order', 'nextNumber()', 'normal', 'underline', '#121816', false],
    ['PaymentMethod', 'pay(amount)', 'italic', 'none', '#121816', false],
    ['PaymentMethod', 'refund(amount)', 'italic', 'none', '#121816', false],
  ])
})

test('a generic alone as the class name and a literal entity in a field survive both exports', async () => {
  const view = shop([0])
  const box = view.layouts.wide.boxes[0]
  view.nodes[0].label = box.lines[0] = '<T>'
  view.nodes[0].sections[0].rows[0].name = box.sections[0].rows[0].lines[0] = 'a&lt;b'
  const { words } = await draw(view)
  for (const literal of ['<T>', 'a&lt;b']) assert.ok(words.some((w) => w.text === literal), literal)
  for (const account of await accounts(view)) assert.match(account, /<T>.*a&lt;b, int/)
})

/** Keep the horizontal link from Card to Customer, without the numbers at its ends. */
function between(from, to, style, label) {
  const view = shop([3, 4], [4])
  const edge = view.edges[0]
  Object.assign(edge, { ends: { from, to }, style, label })
  delete edge.endWords
  if (!label) delete edge.relation
  for (const { routes } of Object.values(view.layouts)) {
    delete routes[0].ends
    if (!label) routes[0].label = null
  }
  return view
}

const dashed = '4px, 5px'
const triangle = [416, 332.5, 13, 15, '#141b19', true, true, false, true]
const arrow = [421, 335, 8, 10, undefined, false, true, false, true]
const mark = (s) => [...bounds(s), s.fill, s.left, s.right, s.top, s.corner]

for (const [end, dash, label, width, tip] of [
  ['triangle', 'none', 'is a kind of', 172, triangle],
  ['triangle', dashed, 'acts as', 172, triangle],
  ['diamond', 'none', 'is part of', 165, [409, 334, 20, 12, '#a9bbb2', true, true, true, false]],
  ['hollow-diamond', 'none', 'belongs to', 165, [409, 334, 20, 12, '#141b19', true, true, true, false]],
  ['open', 'none', 'knows about', 184, arrow],
  ['open', dashed, 'uses', 184, arrow],
  ['none', 'none', 'is linked to', 185],
  ['none', dashed, 'is related to', 185],
]) {
  test('“' + label + '” runs to the back of its mark or all the way to the class', async () => {
    const view = between('none', end, dash === dashed ? 'dotted' : 'solid', label)
    const { words, shapes } = await draw(view, 'wide', 'dark')
    assert.deepEqual(words.filter(outside).map(text), [label])
    const ink = shapes.filter((s) => outside(s) && s.stroke)
    assert.deepEqual(ink.filter((s) => !s.h).map((s) => [...bounds(s), s.dash]), [[244, 340, width, 0, dash]])
    assert.deepEqual(ink.filter((s) => s.h).map(mark), tip ? [tip] : [])
  })
}

test('two marked ends leave the middle blank and both meanings go in the legend', async () => {
  const result = await draw(between('triangle', 'hollow-diamond', 'solid', ''), 'wide', 'dark')
  assert.deepEqual(result.words.filter(outside), [])
  const ink = result.shapes.filter((s) => outside(s) && s.stroke).sort((a, b) => a.x - b.x)
  assert.deepEqual(mark(ink[0]), [244, 332.5, 13, 15, '#141b19', true, true, false, false])
  assert.deepEqual(bounds(ink[1]), [257, 340, 152, 0])
  assert.deepEqual(ink.slice(2).map(mark), [[409, 334, 20, 12, '#141b19', true, true, true, false]])
  assert.deepEqual(legend(result).map(text).sort(), [
    '#', '+', 'belongs to', 'for itself and its kinds', 'anyone can use it', 'is a kind of',
    'only for itself', 'what it can do', '−',
  ].sort())
})

test('the author’s “places” moves “knows about” to a right-pointing sample in the legend', async () => {
  const result = await draw()
  const middle = result.words.filter((w) => outside(w) && w.y > 207 && w.y < 242)
  assert.deepEqual(middle.map(text), ['places'])
  assert.deepEqual(legend(result).map(entry), [
    'what it can do', '+', 'anyone can use it', '−', 'only for itself', '#', 'for itself and its kinds',
    'italic', 'each kind does it its own way', 'underline', 'one shared by all', 'knows about',
  ])
  const [line] = result.shapes.filter((s) => s.legend && !s.h)
  const [tip] = result.shapes.filter((s) => s.legend && s.w === 8 && s.h === 10)
  assert.ok(line.x < tip.x && !tip.left && tip.right)
})

test('a class with only private fields explains just the minus', async () => {
  const view = shop([0])
  view.nodes[0].sections.pop()
  view.layouts.wide.boxes[0].sections.pop()
  assert.deepEqual(legend(await draw(view)).map(text), ['−', 'only for itself'])
})

test('all twelve samples and meanings fit below a 288 px drawing in reading order', async () => {
  const view = shop([0, 1, 2, 3, 4, 5], [0, 1, 2, 4, 5])
  view.layouts.compact.width = 288
  view.nodes[0].sections[0].rows[0].visibility = 'package'
  for (const edge of view.edges) {
    edge.label = 'handles'
    delete edge.relation
  }
  const result = await draw(view, 'compact')
  const entries = legend(result)
  assert.deepEqual(entries.slice(0, 13).map(entry), [
    'what it can do', '+', 'anyone can use it', '−', 'only for itself', '#', 'for itself and its kinds',
    '~', 'for code in the same package', 'italic', 'each kind does it its own way', 'underline',
    'one shared by all',
  ])
  assert.deepEqual(entries.slice(13).map(text).sort(),
    ['acts as', 'belongs to', 'is a kind of', 'is part of', 'uses'])
  const samples = result.shapes.filter((s) => s.legend)
  assert.ok(samples.some((s) => s.fill === '#e4ece8'))
  const tips = samples.filter((s) => s.h && s.w <= 20)
  assert.deepEqual(tips.map((s) => [s.w, s.h, s.fill, s.corner]).sort(), [
    [13, 15, '#ffffff', true], [13, 15, '#ffffff', true], [20, 12, '#36443e', false],
    [20, 12, '#ffffff', false], [8, 10, undefined, true],
  ].sort())
  assert.equal(result.paper.w, 288)
  for (const { x, y, w, h } of [...samples, ...entries])
    assert.ok(x >= 0 && x + w <= 288 && y >= 1208 && y + h <= result.paper.h)
})

/** A small part in the unused space to the right of Order. */
function extra(view, id, label, shape, y, w, h, titleY) {
  const node = { ...view.nodes[0], id, label, shape }
  delete node.sections
  view.nodes.push(node)
  view.layouts.wide.boxes.push({
    id, x: 844, y, w, h, titleY, lines: [label], subtitle: [], detailY: h, details: [], rows: [],
  })
  return node
}

test('only the note for Order has a dotted line to the class', async () => {
  const view = shop([1])
  extra(view, 'note 1', 'Check first', 'note', 37, 130, 34, 22).attached = 'Order'
  extra(view, 'note 2', 'Shop only', 'note', 274, 130, 34, 22)
  const { words, shapes } = await draw(view)
  assert.deepEqual(words.filter((w) => w.node?.startsWith('note ')).map(text), ['Check first', 'Shop only'])
  const notes = shapes.filter((s) => s.fill === '#e4ece8' && s.node?.startsWith('note '))
  assert.deepEqual(notes.map(bounds), [[844, 37, 130, 34], [844, 274, 130, 34]])
  const lines = shapes.filter((s) => outside(s) && s.stroke)
  assert.deepEqual(lines.map((s) => [...bounds(s), s.dash]), [[659, 54, 185, 0, dashed]])
})

test('two lollipops named Port each get a small round face and a plain link', async () => {
  const view = shop([1])
  for (const [id, y] of [['interface 1', 30], ['interface 2', 107]]) {
    extra(view, id, 'Port', 'round', y, 84, 48, 29)
    const key = 'Order>' + id
    view.edges.push({
      id: key, from: 'Order', to: id, label: '', ends: { from: 'none', to: 'none' },
      style: 'solid', weight: 'normal', heavy: false,
    })
    view.layouts.wide.routes.push({
      key, points: [{ x: 659, y: y + 24 }, { x: 844, y: y + 24 }], distances: [0, 185], label: null,
    })
  }
  const { words, shapes } = await draw(view)
  assert.deepEqual(words.filter((w) => w.text === 'Port').map((w) => w.node), ['interface 1', 'interface 2'])
  const faces = shapes.filter((s) => s.node?.startsWith('interface ') && s.fill)
  assert.deepEqual(faces.map(bounds), [[844, 30, 84, 48], [844, 107, 84, 48]])
  // A class with 4 px corners would have a perimeter of 257 px.
  assert.ok(faces.every((s) => s.length < 250))
  assert.deepEqual(shapes.filter((s) => outside(s) && s.stroke).map((s) => [...bounds(s), s.dash]),
    [[659, 54, 185, 0, 'none'], [659, 131, 185, 0, 'none']])
})

test('both accounts introduce the interface and say what its abstract method gives', async () => {
  const view = shop([2])
  const methods = view.nodes[0].sections[0].rows
  methods.pop()
  delete methods[0].visibility
  const sentence =
    'PaymentMethod, interface. It can: pay(amount), gives Receipt, each kind does it its own way.'
  for (const account of await accounts(view)) assert.ok(account.includes(sentence), account)
})

test('both accounts spell out visibility and say which method is shared', async () => {
  const view = shop([1, 4])
  view.nodes[0].sections[0].rows[1].visibility = 'package'
  for (const account of await accounts(view)) {
    assert.match(account, /private: number, String.*package: status, Status/)
    assert.match(account, /public: nextNumber\(\), gives String, one shared by all/)
    assert.match(account, /public: name, String.*protected: email, String/)
    assert.doesNotMatch(account, /[+−#~]/)
  }
})

for (const [author, sentence] of [
  [false, 'At least one OrderLine is part of one Order.'],
  [true, 'One Order contains at least one OrderLine.'],
]) {
  test('a diamond on the first class reads “' + sentence + '”', async () => {
    const view = shop([1, 0], [0])
    const edge = view.edges[0]
    Object.assign(edge, {
      id: 'Order>OrderLine', from: 'Order', to: 'OrderLine', ends: { from: 'diamond', to: 'none' },
      endWords: { from: 'one', to: 'at least one' },
    })
    if (author) {
      edge.label = 'contains'
      delete edge.relation
    }
    for (const account of await accounts(view)) {
      assert.ok(account.includes(sentence), account)
      assert.doesNotMatch(account, /can’t exist|[←→]/)
      if (author) assert.doesNotMatch(account, /is part of/)
    }
  })
}
