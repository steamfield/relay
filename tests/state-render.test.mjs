/** What a still state diagram shows on the page and says in its text version. */
import assert from 'node:assert/strict'
import { after, before, test } from 'node:test'
import { chromium } from 'playwright-core'
import { renderFigure, renderSvg } from '@steamfield/relay/render'
import { value } from './fixtures.mjs'
import { scene, wide } from './state-fixtures.mjs'

const svg = (diagram, options) => value(renderSvg(diagram, options))
const figure = (diagram) => value(renderFigure(diagram, { instanceId: 'order' }))

let browser, page
before(async () => {
  browser = await chromium.launch()
  page = await browser.newPage()
})
after(() => browser?.close())

/** Read positions after translation, so a shape can be placed directly or inside a group. */
async function draw(diagram, layout = 'wide', theme = 'light') {
  await page.setContent('<!doctype html><body style="margin:0">' + svg(diagram, { layout, theme }))
  return page.evaluate(() => {
    const all = (selector) => [...document.querySelectorAll(selector)]
    const ids = (name) => all('[data-' + name + ']').map((e) => e.dataset[name])
    const bounds = (element) => {
      const { x, y, width, height } = element.getBoundingClientRect()
      return [x, y, width, height]
    }
    const shapes = (node) => [...node.querySelectorAll('*')].filter((e) => e instanceof SVGGeometryElement)
    const paint = (e, key) => e.closest('[' + key + ']')?.getAttribute(key)
    const nodes = {}
    for (const node of all('[data-node]')) {
      nodes[node.dataset.node] = {
        face: !!node.querySelector('.face'),
        shapes: shapes(node).map((e) => ({
          bounds: bounds(e),
          fill: paint(e, 'fill'),
          stroke: paint(e, 'stroke'),
          weight: parseFloat(getComputedStyle(e).strokeWidth),
          radius: e.rx?.baseVal.value ?? e.r?.baseVal.value,
          length: Math.round(e.getTotalLength()),
        })),
      }
    }
    const words = all('text').map((e) => {
      const at = new DOMPoint(e.x.baseVal[0].value, e.y.baseVal[0].value).matrixTransform(e.getCTM())
      return {
        text: e.textContent, x: at.x, y: at.y, size: parseFloat(getComputedStyle(e).fontSize),
        bounds: bounds(e), legend: !!e.closest('[data-legend]'),
      }
    })
    return {
      nodes, parts: ids('node'), routes: ids('route'), terminals: ids('terminal'),
      lines: all('[data-route]').flatMap(shapes).map((e) => paint(e, 'stroke')),
      frames: all('[data-group]').flatMap(shapes).filter((e) => paint(e, 'stroke')).map(bounds),
      words, legend: words.filter((word) => word.legend), paper: bounds(document.querySelector('svg')),
    }
  })
}

test('both drawings keep every part, link and arrow in order, with a face for each mark', async () => {
  const links = [
    'start of diagram>placed', 'placed>check', 'check>Shipping', 'check>refunded',
    'start of Shipping>packing', 'refunded>end of diagram',
  ]
  const marks = ['check', 'start of diagram', 'start of Shipping', 'end of diagram']
  for (const layout of ['wide', 'compact']) {
    const drawing = await draw(scene, layout)
    assert.deepEqual(drawing.parts, ['placed', 'packing', 'refunded', ...marks])
    assert.deepEqual(drawing.routes, links)
    assert.deepEqual(drawing.terminals, links)
    for (const id of marks) assert.ok(drawing.nodes[id].face, id)
  }
})

test('a still state has rounded corners, a plain face and its name 16 pixels in', async () => {
  const { nodes, words } = await draw(scene)
  const [part] = nodes.placed.shapes
  assert.deepEqual(nodes.placed.shapes.map((s) => s.fill), ['#ffffff'])
  assert.deepEqual(part.bounds, [62, 84, 134, 52])
  assert.deepEqual([part.radius, part.weight, part.stroke], [14, 1.25, '#36443e'])
  assert.deepEqual(words.filter((w) => w.text === 'Placed').map((w) => [w.x, w.y, w.size]), [[78, 115, 15]])
  assert.ok(!words.some((w) => w.text === 'Now'))
})

test('each start is a solid dot, including the one inside Shipping', async () => {
  const { nodes } = await draw(scene)
  const dots = ['start of diagram', 'start of Shipping'].map((id) => {
    const [dot] = nodes[id].shapes
    return [dot.bounds, dot.radius, dot.fill]
  })
  assert.deepEqual(dots, [[[21, 103, 14, 14], 7, '#36443e'], [[442, 103, 14, 14], 7, '#36443e']])
})

test('the end has a smaller dot inside a ring on the phone', async () => {
  const { nodes } = await draw(scene, 'compact')
  const [ring, dot] = nodes['end of diagram'].shapes
  assert.deepEqual(ring.bounds, [91, 403, 18, 18])
  assert.deepEqual([ring.radius, ring.fill, ring.stroke, ring.weight], [9, '#ffffff', '#36443e', 1.5])
  assert.deepEqual([dot.bounds, dot.radius, dot.fill], [[95.5, 407.5, 9, 9], 4.5, '#36443e'])
})

test('the choice is a tinted diamond with four equal sloping sides', async () => {
  const { nodes } = await draw(scene)
  const [diamond] = nodes.check.shapes
  assert.deepEqual(diamond.bounds, [312, 95, 30, 30])
  // The perimeter of a diamond spanning 30 pixels rounds to 85, a circle to 94 and a square to 120.
  assert.equal(diamond.length, 85)
  assert.deepEqual([diamond.fill, diamond.stroke, diamond.weight], ['#e4ece8', '#36443e', 1.25])
})

test('a dark still uses the dark palette and the stronger resting line on every link', async () => {
  const { nodes, lines } = await draw(scene, 'wide', 'dark')
  assert.equal(nodes.placed.shapes[0].fill, '#1b2824')
  assert.equal(nodes.check.shapes[0].fill, '#30433c')
  assert.equal(nodes['start of diagram'].shapes[0].fill, '#a9bbb2')
  assert.deepEqual([...new Set(lines)], ['#a9bbb2'])
})

test('the phone keeps the group heading on its frame and each condition at its link', async () => {
  const { frames, words } = await draw(scene, 'compact')
  assert.deepEqual(frames, [[2, 239, 250, 142]])
  const positions = Object.fromEntries(words.map((w) => [w.text, [w.x, w.y]]))
  assert.deepEqual(positions.Shipping, [16, 262])
  assert.deepEqual(positions['card approved'], [100, 132])
  assert.deepEqual(positions['in stock'], [100, 219])
  assert.deepEqual(positions['sold out'], [155, 170])
  assert.ok(words.every((w) => w.size >= 12))
})

/** An order can end immediately or start Packing and Billing together. */
function parallel() {
  const [, packing, , choice, start, , end] = scene.nodes
  const bar = (id, mark, label) => ({ ...choice, id, mark, label, shape: 'square' })
  const nodes = [
    start, choice, bar('split', 'fork', 'Split'), { ...packing, group: null },
    { ...packing, group: null, id: 'billing', label: 'Billing' }, bar('meet', 'join', 'Join'), end,
  ]
  const links = [[0, 1], [1, 2], [1, 6], [2, 3], [2, 4], [3, 5], [4, 5], [5, 6]]
  const edges = links.map(([a, b]) => {
    const from = nodes[a].id, to = nodes[b].id
    return { ...scene.edges[0], id: from + '>' + to, from, to }
  })
  // Turn the marks and links together. The two states keep their names horizontal.
  function layout(phone) {
    const point = (x, y) => phone ? { x: y, y: x } : { x, y }
    const mark = (i, x, y, w, h) => ({
      ...wide.boxes[3], id: nodes[i].id, ...point(x, y), w: phone ? h : w, h: phone ? w : h,
      detailY: phone ? w : h,
    })
    const state = (i, center) => ({
      ...wide.boxes[0], id: nodes[i].id, lines: [nodes[i].label], w: 124,
      ...point(phone ? 194 : 158, center - (phone ? 62 : 26)),
    })
    const boxes = [
      mark(0, 5, 137, 14, 14), mark(1, 47, 129, 30, 30), mark(2, 116, 113, 6, 62),
      state(3, 72), state(4, 216), mark(5, 320, 113, 6, 62), mark(6, 381, 135, 18, 18),
    ]
    const first = phone ? 194 : 158, last = phone ? 246 : 282
    const paths = [
      [[19, 144], [47, 144]], [[77, 144], [116, 144]],
      [[62, 129], [62, 4], [390, 4], [390, 135]],
      [[122, 133], [140, 133], [140, 72], [first, 72]],
      [[122, 155], [140, 155], [140, 216], [first, 216]],
      [[last, 72], [300, 72], [300, 133], [320, 133]],
      [[last, 216], [300, 216], [300, 155], [320, 155]],
      [[326, 144], [381, 144]],
    ]
    const routes = paths.map((path, i) => {
      const points = path.map(([x, y]) => point(x, y))
      const distances = [0]
      for (const [j, p] of points.entries()) {
        if (j) distances.push(distances[j - 1] + Math.hypot(p.x - points[j - 1].x, p.y - points[j - 1].y))
      }
      return { key: edges[i].id, points, distances, label: null }
    })
    return { width: phone ? 288 : 408, height: phone ? 408 : 288, solves: 0, boxes, groups: [], routes }
  }
  return { ...scene, nodes, edges, groups: [], layouts: { wide: layout(false), compact: layout(true) } }
}

test('the split and join turn across the flow and reach 20 pixels past the outer links', async () => {
  const bars = async (layout) => {
    const { nodes } = await draw(parallel(), layout)
    return ['split', 'meet'].map((id) => {
      assert.ok(nodes[id].face, id)
      const [bar] = nodes[id].shapes
      return [bar.bounds, bar.fill]
    })
  }
  assert.deepEqual(await bars('wide'), [[[116, 113, 6, 62], '#36443e'], [[320, 113, 6, 62], '#36443e']])
  assert.deepEqual(await bars('compact'), [[[113, 116, 62, 6], '#36443e'], [[113, 320, 62, 6], '#36443e']])
})

for (const [width, diagram, meanings] of [
  [328, scene, ['starts here', 'ends here', 'one or the other']],
  [288, parallel(), [
    'starts here', 'ends here', 'one or the other', 'all of them start', 'waits for all of them',
  ]],
]) {
  test('the legend wraps at ' + width + ' pixels and explains each mark in use once', async () => {
    const { legend, paper } = await draw(diagram, 'compact')
    assert.equal(paper[2], width)
    assert.deepEqual(legend.map((w) => w.text).sort(), meanings.toSorted())
    assert.ok(new Set(legend.map((w) => w.y)).size > 1)
    for (const { text, bounds: [x, y, w, h] } of legend) {
      assert.ok(x >= 0 && x + w <= width && y >= diagram.layouts.compact.height && y + h <= paper[3], text)
    }
  })
}

/** Replace the choice with a second state at the end of the approval link. */
function payment(from = 'Placed', to = 'Paid') {
  const [placed] = scene.nodes
  const nodes = [{ ...placed, label: from }, { ...placed, id: 'paid', label: to }]
  const edge = { ...scene.edges[1], id: 'placed>paid', to: 'paid' }
  const layout = (base, x, y) => {
    const first = { ...base.boxes[0], lines: [from] }
    const second = { ...first, id: 'paid', x, y, lines: [to] }
    const route = { ...base.routes[1], key: 'placed>paid' }
    return { ...base, boxes: [first, second], groups: [], routes: [route] }
  }
  const layouts = { wide: layout(wide, 312, 84), compact: layout(scene.layouts.compact, 25, 164) }
  return { ...scene, nodes, edges: [edge], groups: [], layouts }
}

test('a transition between ordinary states needs no legend', async () => {
  assert.deepEqual((await draw(payment())).legend, [])
})

test('a subtitle sits below the name and does not replace it', async () => {
  const order = payment()
  order.nodes[1].subtitle = 'By card'
  for (const layout of Object.values(order.layouts))
    Object.assign(layout.boxes[1], { h: 70, detailY: 70, subtitle: ['By card'] })
  const { words } = await draw(order)
  const state = words.filter((w) => w.text === 'Paid' || w.text === 'By card')
  assert.deepEqual(state.map((w) => [w.text, w.x, w.y]), [['Paid', 328, 115], ['By card', 328, 133]])
})

test('an Arabic state name stays inside its box on a right-to-left page', async () => {
  await page.setContent('<html dir="rtl"><body>' + figure(payment('قيد الدفع')) + '</body></html>')
  const names = await page.locator('[data-node="placed"]').evaluateAll((nodes) => nodes.map((node) => {
    const box = node.querySelector('.face').getBoundingClientRect()
    const name = node.querySelector('text')
    const { left, right } = name.getBoundingClientRect()
    return [name.textContent, left >= box.left && right <= box.right]
  }))
  assert.deepEqual(names, [['قيد الدفع', true], ['قيد الدفع', true]])
})

test('the accessible title names the image and the figure region, even with angle brackets', async () => {
  const accessible = { title: 'Orders <today>', description: 'An order can be refunded.' }
  const order = { ...scene, title: 'Orders', accessible }
  await page.setContent(svg(order))
  assert.equal(await page.locator('svg title').textContent(), 'Orders <today>')
  assert.match(await page.locator('svg desc').textContent(), /An order can be refunded\./)
  await page.setContent(figure(order))
  assert.equal(await page.getByRole('region', { name: 'Orders <today>', exact: true }).count(), 1)
  assert.match(await page.locator('figcaption').textContent(), /An order can be refunded\./)
  assert.equal(await page.locator('today').count(), 0)
})

/** Read only the text equivalent, so words printed on the drawing cannot satisfy the check. */
function accounts(diagram) {
  const description = svg(diagram).match(/<desc\b[^>]*>([\s\S]*?)<\/desc>/)[1]
  const caption = figure(diagram).match(/<figcaption\b[^>]*>([\s\S]*?)<\/figcaption>/)[1]
  return [description, caption].map((text) => text.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' '))
}

test('an ordinary transition reads as a sentence with its condition in both text versions', () => {
  for (const text of accounts(payment()))
    assert.equal(text.split('Placed goes to Paid: card approved.').length, 2, text)
})

test('two states with the same name can be told apart in the transition', () => {
  for (const text of accounts(payment('Ready', 'Ready'))) {
    const transition = /(Ready(?:(?!Ready).)*) goes to (Ready.*?): card approved\./.exec(text)
    assert.ok(transition, text)
    assert.notEqual(transition[1], transition[2], text)
  }
})

test('a choice without incoming text says both alternatives without naming the mark', () => {
  const order = structuredClone(scene)
  order.edges[1].label = ''
  for (const layout of Object.values(order.layouts)) layout.routes[1].label = null
  for (const text of accounts(order)) {
    assert.match(text, /After Placed, one or the other: Shipping if in stock, Refunded if sold out\./)
    assert.doesNotMatch(text, /\bChoice\b/)
  }
})

test('the text version lists Packing under Shipping, apart from the other states', () => {
  for (const text of accounts(scene)) assert.match(text, /Shipping\b(?:(?!Placed|Refunded)[^.])*\bPacking\b/)
})
