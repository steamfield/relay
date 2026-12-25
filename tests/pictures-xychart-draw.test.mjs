/** What an XY chart shows at article and phone widths, measured in a browser. */
import assert from 'node:assert/strict'
import { after, before, test } from 'node:test'
import { chromium } from 'playwright-core'
import { outcome, prepare } from '@steamfield/relay'
import { layout } from '@steamfield/relay/layout'
import { pictures } from '../dist/render/picture.js'
import { platesFor } from '../dist/render/plates.js'
import { value } from './fixtures.mjs'
import { dark, light, team } from './palettes.mjs'
import { typeExamples } from './pictures-types-fixtures.mjs'

const orders = typeExamples.xychart
const draw = async (view, width = 1088) => value(await layout(view, width))
const phone = async (view) => value(await prepare(view)).layouts.compact
const near = (actual, expected, tolerance = 0.5) =>
  assert.ok(Math.abs(actual - expected) <= tolerance, `${actual} should be within ${tolerance} of ${expected}`)

let browser, page
before(async () => {
  browser = await chromium.launch()
  page = await browser.newPage()
})
after(() => browser?.close())

/** Supply both halves of the view so drawing doesn't depend on the source reader. */
function chart(names, plots, range, direction = '') {
  const series = plots.map(([type, values, name = '']) => ({
    type, name, points: values.map((y, i) => ({ x: names[i], y })),
  }))
  const lines = plots.map(([type, values, name]) =>
    `${type}${name ? ' "' + name + '"' : ''} [${values.join(', ')}]`)
  const source = [`xychart${direction}`, `x-axis [${names.join(', ')}]`, 'y-axis ' + range, ...lines].join('\n')
  const data = { kind: 'xychart', x: { title: '', names }, y: { title: '', range: range.split(' --> ').map(Number) }, series, ...(direction && { isLying: true }) }
  return { ...orders.view, picture: { ...orders.view.picture, source, data } }
}

/** Read the visible rectangles and text at the scale the reader gets, including rotations. */
async function measure({ width, picture }) {
  await page.setContent(`<style>body{margin:0}svg{width:${width}px}</style>${picture.svg}`)
  return page.evaluate(async () => {
    await document.fonts.ready
    const all = (selector) => [...document.querySelectorAll(selector)]
    const box = (node) => node.getBoundingClientRect().toJSON()
    const texts = all('text').map((node) => {
      const { x, y, width, height } = node.getBBox()
      const matrix = node.getScreenCTM()
      const point = (u, v) => new DOMPoint(u, v).matrixTransform(matrix)
      const angle = Math.round(Math.atan2(matrix.b, matrix.a) * 180 / Math.PI)
      const size = parseFloat(getComputedStyle(node).fontSize) * Math.hypot(matrix.a, matrix.b)
      const end = point(x + width, y + height / 2)
      // Across parallel labels, the distance perpendicular to their baselines decides whether they touch.
      const middle = point(x + width / 2, y + height / 2)
      const across = (middle.x + middle.y) / Math.SQRT2
      const thickness = height * Math.hypot(matrix.a, matrix.b)
      const baseline = point(0, node.y.baseVal[0]?.value ?? 0).y - 5
      return { ...box(node), text: node.textContent, angle, size, end: end.x, across, thickness, baseline }
    })
    const bars = all('svg > rect[stroke]').map(box)
    const axes = all('svg > line').map(box).filter(({ width, height }) => !width || !height)
    return { bars, texts, axes }
  })
}

const labels = (texts, names) => texts.filter(({ text }) => names.includes(text))
const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun']
const amounts = ['180', '210', '260', '250', '340', '430']

for (const [column, width, height] of [
  [1088, 720, 340], [720, 720, 340], [328, 328, 240], ['phone', 328, 300],
])
  test(`Orders a day at ${column} shows values only when they fit at 12 px`, async () => {
    const geometry = column === 'phone' ? await phone(orders.view) : await draw(orders.view, column)
    near(geometry.width, width, 4)
    near(geometry.height, height, 4)
    const { bars, texts, axes } = await measure(geometry)
    assert.equal(bars.length, 6)
    assert.deepEqual(labels(texts, months).map(t => t.text), months)
    assert.ok(texts.every(t => t.size >= 12))
    assert.ok(labels(texts, amounts).length)
    const zero = texts.find(t => t.text === '0').baseline
    const unit = (zero - texts.find(t => t.text === '400').baseline) / 400
    near(axes[0].y, zero)
    bars.forEach((bar, i) => near(bar.height, Number(amounts[i]) * unit))
  })

function inBars(texts, bars) {
  return texts.filter(t => bars.some(b => t.x + t.width / 2 > b.left && t.x + t.width / 2 < b.right &&
    t.y + t.height / 2 > b.top && t.y + t.height / 2 < b.bottom)).map(t => t.text)
}

const first = ['bar', [-5, 0, 10]]
const second = ['bar', [10, 5, -5]]
const third = ['bar', [5, -10, 5]]
const goal = ['line', [2, 3, 4], 'Goal']

for (const direction of ['vertical', 'horizontal'])
  for (const [plots, expected] of [
    [[first, goal, second], [[-5, 10], [0, 5], [10, -5]]],
    [[first, goal, second, third], [[-5, 10, 5], [0, 5, -10], [10, -5, 5]]],
  ])
    test(`${plots.length - 1} ${direction} bar series share zero and sit side by side`, async () => {
      const horizontal = direction === 'horizontal'
      const view = chart(['A', 'B', 'C'], plots, '-10 --> 10', horizontal ? ' horizontal' : '')
      const { bars, texts, axes } = await measure(await draw(view))
      const [along, length, across, breadth] = horizontal
        ? ['x', 'width', 'y', 'height'] : ['y', 'height', 'x', 'width']
      const center = (box) => box[across] + box[breadth] / 2
      const tick = (name) => texts.find(t => t.text === name)
      const mark = (name) => horizontal ? tick(name).x + tick(name).width / 2 : tick(name).baseline
      const zero = mark('0')
      const unit = (mark('10') - zero) / 10
      assert.ok(horizontal ? unit > 0 : unit < 0)
      assert.equal(axes.length, 1)
      near(axes[0][along], zero)
      assert.equal(inBars(texts, bars).length, 0)
      assert.equal(bars.length, 3 * (plots.length - 1))
      bars.sort((a, b) => center(a) - center(b))
      for (const [i, values] of expected.entries()) {
        const group = bars.slice(i * values.length, (i + 1) * values.length)
        const name = tick('ABC'[i])
        near((center(group[0]) + center(group.at(-1))) / 2, horizontal ? name.baseline : center(name), 1)
        for (const [j, amount] of values.entries()) {
          const bar = group[j]
          assert.ok(bar[breadth] > 0)
          near(bar[breadth], group[0][breadth])
          if (j) near(bar[across], group[j - 1][across] + group[j - 1][breadth] + 6)
          near(bar[length], Math.abs(amount * unit))
          near(bar[along], zero + Math.min(0, amount * unit))
        }
      }
    })

test('turning off values leaves the six bars without their numbers', async () => {
  const view = structuredClone(orders.view)
  view.picture.options.showDataLabel = false
  const { bars, texts } = await measure(await draw(view))
  assert.equal(bars.length, 6)
  assert.deepEqual(inBars(texts, bars), [])
})

for (const direction of ['', ' horizontal'])
  test('a short' + direction + ' bar has room outside', async () => {
    const view = chart(['A', 'B'], [['bar', [1, 87]]], '0 --> 100', direction)
    const { texts, bars } = await measure(await draw(view))
    assert.deepEqual(labels(texts, ['1', '87']).map(t => t.text), ['1', '87'])
    assert.deepEqual(inBars(texts, bars), [])
  })

const year = [...months, 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']
const days = Array.from({ length: 60 }, (_, i) => 'Day' + (i + 1))
for (const [names, angle] of [[months, 0], [year, -45], [days, -45], [['W'.repeat(80), 'Feb', 'Mar'], -45]])
  test(`a phone keeps ${names.length} names whole, apart and aligned with their bars`, async () => {
    const view = chart(names, [['bar', names.map(() => 80)]], '0 --> 100')
    const geometry = await phone(view)
    const { texts, bars } = await measure(geometry)
    const words = labels(texts, names)
    assert.deepEqual(words.map(t => t.text), names)
    assert.equal(bars.length, names.length)
    if (names.length === 60) assert.ok(geometry.width >= 1608)
    for (const [i, word] of words.entries()) {
      const bar = bars[i]
      assert.equal(word.angle, angle)
      assert.ok(word.size >= 12 && word.left >= -1 && word.right <= geometry.width + 1, word.text)
      assert.ok(word.bottom <= geometry.height + 1 && word.top >= bar.bottom - 1, word.text)
      near(angle ? word.end : word.x + word.width / 2, bar.x + bar.width / 2, 3)
      if (!i) continue
      const previous = words[i - 1]
      if (angle) assert.ok(word.across - previous.across >= (word.thickness + previous.thickness) / 2, word.text)
      else assert.ok(word.left >= previous.right, word.text)
    }
  })

const palette = {
  light: { ...light, ...team.light, gateway: '#ffd0aa', stroke: '#663311' },
  dark: { ...dark, ...team.dark, gateway: '#443322', stroke: '#ffccaa' },
}
const range = { start: 0, end: 7, line: 1, column: 1 }
const barColor = { name: 'plotColorPalette0', use: 'area', color: '#ffaabb', range }
const lineColor = { name: 'plotColorPalette1', use: 'line', color: '#ffffff', range }
const axes = [
  { name: 'xAxisLabelColor', use: 'text', on: 'paper', color: '#ffffff', range },
  { name: 'xAxisLineColor', use: 'line', color: '#777777', range },
]

/** The key is part of the same picture as the series. */
async function show(scene, colors, mode, slot = 'wide') {
  const { width, height } = scene.layouts[slot]
  const plates = platesFor(colors[mode], mode)
  const painted = pictures({ ...scene, palette: colors }, value(outcome(scene)), slot, plates, 0)
  await page.setContent(`<svg width="${width}" height="${height}">${painted.markup}</svg>`)
  return page.locator('.face > g')
}

const paints = (selector, attribute) => page.locator(selector).evaluateAll(
  (nodes, name) => [...new Set(nodes.map(node => node.getAttribute(name)))], attribute)

test('the fixture names its bar swatch and line sample in the legend', async () => {
  const key = await show(value(await prepare(orders.view)), { light, dark }, 'light')
  assert.deepEqual(await key.locator('text').allTextContents(), ['2027', 'Goal'])
  const shapes = await key.locator('rect[stroke], path:not([transform])').evaluateAll(nodes => nodes.map(node => {
    const { width, height } = node.getBoundingClientRect()
    return [width, height, getComputedStyle(node).strokeWidth]
  }))
  assert.deepEqual(shapes, [[28, 20, '1.25px'], [30, 0, '2px']])
})

for (const [mode, colors, label, line] of [
  ['light', { light, dark }, '#121816', '#8fdfe6'], ['dark', { light, dark }, '#ffffff', '#1d6b74'],
  ['light', palette, '#2b1a10', '#8f8f8f'], ['dark', palette, '#ffffff', '#ffffff'],
])
  test(`bars, axis and remaining line on ${mode} ${colors === palette ? 'team' : 'Relay'} paper`, async () => {
    const view = structuredClone(orders.view)
    view.picture.own = colors === palette ? [barColor, lineColor, ...axes] : [barColor, ...axes]
    const scene = value(await prepare(view))
    await show(scene, colors, mode)
    assert.deepEqual(await paints('.face > rect:nth-of-type(3n+2)', 'fill'), ['#ffaabb'])
    assert.deepEqual(await paints('[data-node] text:text-is("Jan")', 'fill'), [label])
    assert.deepEqual(await paints('.face > line', 'stroke'), ['#777777'])
    assert.deepEqual(await paints('.face > path[transform]', 'stroke'), [line])
    assert.deepEqual(await paints('.face > g rect:nth-child(2)', 'fill'), ['#ffaabb'])
    assert.deepEqual(await paints('.face > g path[transform]', 'stroke'), [line])
  })

test('a phone wraps the key and uses a team swatch for Bars 1 and a line for the author’s goal', async () => {
  const view = chart(['A', 'B'], [['bar', [8, 6]], ['line', [5, 7], 'Orders promised by the end of the month']],
    '-0.00001 --> 10')
  const key = await show(value(await prepare(view)), palette, 'light', 'compact')
  const text = await key.locator('text').allTextContents()
  assert.equal(text.join(' '), 'Bars 1 Orders promised by the end of the month')
  assert.deepEqual(await paints('.face > g rect:nth-child(2)', 'fill'), ['#ffd0aa'])
  assert.deepEqual(await paints('.face > g path:not([transform])', 'stroke'), ['#663311'])
  const swatch = await key.first().locator('rect[stroke]').boundingBox()
  const line = await key.last().locator('path[transform]').boundingBox()
  assert.ok(line.y > swatch.y + swatch.height)
  const bounds = await key.last().boundingBox()
  const canvas = await page.locator('svg').boundingBox()
  assert.ok(bounds.x >= canvas.x && bounds.x + bounds.width <= canvas.x + 328)
  assert.ok(bounds.y + bounds.height <= canvas.y + canvas.height)
})

test('one series needs no key', async () => {
  const view = chart(['A', 'B'], [['bar', [3, 7]]], '-0.00001 --> 10')
  const key = await show(value(await prepare(view)), { light, dark }, 'light')
  assert.equal(await key.locator('text, rect, path, line').count(), 0)
})

test('a negative bar hangs down and the positive color ends at zero', async () => {
  const view = chart(['A', 'B'], [['bar', [-5, 10]]], '-10 --> 10')
  const { picture } = await draw(view)
  await page.setContent(picture.svg)
  const zero = await page.locator('line').evaluate(n => n.y1.baseVal.value)
  const [negative, positive] = await page.locator('rect[fill="@fill1"]').evaluateAll(nodes =>
    nodes.map(n => ({ y: n.y.baseVal.value, end: n.y.baseVal.value + n.height.baseVal.value })))
  assert.ok(negative.y >= zero && negative.end > zero)
  near(positive.end, zero)
})

test('a value that would cover a line moves inside or stays in the table', async () => {
  const view = chart(['A', 'B'], [['bar', [42, 42]], ['line', [48, 48]]], '0 --> 100')
  const { texts, bars } = await measure(await draw(view))
  assert.deepEqual(inBars(texts, bars), ['42', '42'])
  view.picture.options = { showDataLabelOutsideBar: true }
  assert.deepEqual(labels((await measure(await draw(view))).texts, ['42']), [])
})

test('the key follows source order even though lines are printed last', async () => {
  const view = chart(['A'], [['line', [4], 'Goal'], ['bar', [1]], ['line', [7]], ['bar', [6]]], '0 --> 10')
  const { picture } = await draw(view)
  await page.setContent(picture.svg)
  assert.deepEqual(await page.locator('g text').allTextContents(), ['Goal', 'Bars 1', 'Line 2', 'Bars 2'])
  assert.deepEqual(await page.locator('g [fill^="@fill"]').evaluateAll(ns => ns.map(n => n.getAttribute('fill'))),
    ['@fill1', '@fill2', '@fill3', '@fill4'])
})

for (const width of [328, 720]) for (const direction of ['', ' horizontal'])
  test(`words avoid other marks in a${direction} chart at ${width}`, async () => {
    const view = chart(months, [
      ['line', [150, 230, 340, 450, 480, 420], 'Last year'],
      ['bar', [180, 260, 390, 520, 540, 350], 'This year'],
    ], '0 --> 600', direction)
    view.picture.data.series[0].points[5].label = 'Goal'
    const { picture } = width === 328 ? await phone(view) : await draw(view, width)
    assert.ok(picture.svg.indexOf('<path') > picture.svg.split('<g ')[0].lastIndexOf('<rect'))
    await page.setContent(picture.svg.replaceAll(/="@([\w-]+)"/g, '="black"'))
    const collisions = await page.evaluate(() => {
      const marks = [...document.querySelectorAll('svg > :is(circle, path, line, rect)')]
      return [...document.querySelectorAll('text')].filter(text => {
        const box = text.getBBox()
        for (let x = box.x; x < box.x + box.width; x++)
          for (let y = box.y + 3; y < box.y + box.height - 3; y++) {
            const point = new DOMPoint(x, y).matrixTransform(text.getCTM())
            if (marks.some(mark => {
              const local = point.matrixTransform(mark.getCTM().inverse())
              if (mark.tagName === 'rect' && text.getAttribute('font-weight') === '600') return false
              return mark.isPointInStroke(local) || (mark.matches('rect, circle') && mark.isPointInFill(local))
            })) return true
          }
        return false
      }).map(t => t.textContent)
    })
    assert.deepEqual(collisions, [])
    assert.match(picture.svg, />Goal</)
  })

test('a long name beside a lying bar wraps on a phone, so the chart needs no scrolling', async () => {
  const names = ['Customer support', 'Sales', 'Research and development']
  const drawing = await phone(chart(names, [['bar', [38, 12, 27.5]]], '0 --> 40', ' horizontal'))
  assert.ok(drawing.width <= 328, drawing.width + ' px')
  const words = [...drawing.picture.svg.matchAll(/>([^<]+)<\/text>/g)].map(([, text]) => text)
  assert.ok(!words.includes(names[2]))
  assert.ok(words.join(' ').includes(names[2]))
})

for (const direction of ['', ' horizontal']) for (const width of [328, 720])
  test(`annotations stay by their own mark at ${width}${direction}`, async () => {
    for (const [amounts, goals, labels] of [
      [[120, 150, 180], [130, 140, 150], { 'new goal': 5 }],
      [[40, 30, 20, 60], [30, 25, 50, 10], { launch: 0, record: 3, 'a quiet month': 5 }],
      [[10, 15, 20], [70, 50, 40], { Start: 3, Sale: 1 }],
    ]) {
      const view = chart(months.slice(0, amounts.length), [['bar', amounts], ['line', goals]],
        '0 --> ' + (amounts[0] === 120 ? 200 : Math.max(...amounts, ...goals)), direction)
      for (const [label, i] of Object.entries(labels))
        view.picture.data.series[Number(i >= amounts.length)].points[i % amounts.length].label = label
      const { picture } = width === 328 ? await phone(view) : await draw(view, width)
      await page.setContent(picture.svg)
      const marks = await page.locator('svg > rect[stroke], svg > circle[stroke]').evaluateAll(nodes =>
        nodes.map(n => {
          const { x, y, width, height } = n.getBBox()
          return [x + width / 2, y + height / 2, width, height, n.tagName]
        }))
      for (const [label, i] of Object.entries(labels)) {
        const text = page.getByText(label, { exact: true })
        if (!['Start', 'Sale'].includes(label) && !(await text.count())) continue
        const [cx, cy] = await text.evaluate(n => {
          const b = n.getBBox()
          return [b.x + b.width / 2, b.y + b.height / 2]
        })
        const distances = marks.map(([x, y, w, h, tag]) => tag === 'circle' ? Math.hypot(cx - x, cy - y)
          : Math.hypot(cx - x - (direction ? w / 2 : 0), cy - y + (direction ? 0 : h / 2)))
        assert.ok(distances[i] <= Math.min(...distances) + 1 && distances[i] < 60, label)
      }
    }
  })
