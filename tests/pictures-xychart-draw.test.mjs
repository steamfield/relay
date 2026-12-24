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
const near = (actual, expected, tolerance = 0.1) =>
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
  const data = { kind: 'xychart', x: { title: '', names }, y: { title: '' }, series }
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
      const baseline = point(0, node.y.baseVal[0]?.value ?? 0).y
      return { ...box(node), text: node.textContent, angle, size, end: end.x, across, thickness, baseline }
    })
    const bars = all('rect[stroke]').map(box)
    const axes = all('path, line').map(box).filter(({ width, height }) => !width || !height)
    return { bars, texts, axes }
  })
}

const labels = (texts, names) => texts.filter(({ text }) => names.includes(text))
const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun']
const amounts = ['180', '210', '260', '250', '340', '430']

for (const [column, width, height, values] of [
  [1088, 720, 340, amounts], [720, 720, 340, amounts], [328, 328, 160, []], ['phone', 328, 280, []],
])
  test(`Orders a day at ${column} shows values only when they fit at 12 px`, async () => {
    const geometry = column === 'phone' ? await phone(orders.view) : await draw(orders.view, column)
    near(geometry.width, width, 4)
    near(geometry.height, height, 4)
    const { bars, texts, axes } = await measure(geometry)
    assert.equal(bars.length, 6)
    assert.deepEqual(labels(texts, months).map(t => t.text), months)
    assert.ok(texts.every(t => t.size >= 12))
    assert.deepEqual(inBars(texts, bars), values)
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
          if (j) near(bar[across], group[j - 1][across] + group[j - 1][breadth])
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
  test('a short' + direction + ' bar omits its number while its neighbor keeps it', async () => {
    const view = chart(['A', 'B'], [['bar', [1, 87]]], '-0.0001 --> 100', direction)
    const { texts, bars } = await measure(await draw(view))
    assert.deepEqual(labels(texts, ['1', '87']).map(t => t.text), ['87'])
    assert.deepEqual(inBars(texts, bars), ['87'])
  })

const year = [...months, 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']
const days = Array.from({ length: 60 }, (_, i) => 'Day' + (i + 1))
for (const [names, angle] of [[months, 0], [year, -45], [days, -45], [['W'.repeat(80), 'Feb', 'Mar'], -45]])
  test(`a phone keeps ${names.length} names whole, apart and aligned with their bars`, async () => {
    const view = chart(names, [['bar', names.map(() => 80)]], '-0.0001 --> 100')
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

/** The chart and key share the figure's colors, even before the words renderer is available. */
async function show(scene, colors, mode, slot = 'wide') {
  const { width } = scene.layouts[slot]
  const plates = platesFor(colors[mode], mode)
  const painted = pictures({ ...scene, palette: colors }, value(outcome(scene)), slot, plates, 0)
  const key = painted.legend?.(0, painted.height, width)
  await page.setContent(`<svg width="${width}" height="${painted.height + (key?.height ?? 0)}">
    ${painted.markup}<g id="key">${key?.markup ?? ''}</g></svg>`)
  return page.locator('#key')
}

const paints = (selector, attribute) => page.locator(selector).evaluateAll(
  (nodes, name) => [...new Set(nodes.map(node => node.getAttribute(name)))], attribute)

test('the fixture names its bar swatch and line sample in the legend', async () => {
  const key = await show(orders.scene, { light, dark }, 'light')
  assert.deepEqual(await key.locator('text').allTextContents(), ['2027', 'Goal'])
  const shapes = await key.locator('rect, path, line').evaluateAll(nodes => nodes.map(node => {
    const { width, height } = node.getBoundingClientRect()
    return [width, height, getComputedStyle(node).strokeWidth]
  }))
  assert.deepEqual(shapes, [[30, 20, '1.25px'], [30, 0, '2px']])
})

for (const [mode, colors, label, line] of [
  ['light', { light, dark }, '#121816', '#36443e'], ['dark', { light, dark }, '#ffffff', '#a9bbb2'],
  ['light', palette, '#2b1a10', '#8f8f8f'], ['dark', palette, '#ffffff', '#ffffff'],
])
  test(`bars, axis and remaining line on ${mode} ${colors === palette ? 'team' : 'Relay'} paper`, async () => {
    const view = structuredClone(orders.view)
    view.picture.own = colors === palette ? [barColor, lineColor, ...axes] : [barColor, ...axes]
    const scene = value(await prepare(view))
    await show(scene, colors, mode)
    assert.deepEqual(await paints('[data-node] rect[stroke]', 'fill'), ['#ffaabb'])
    assert.deepEqual(await paints('[data-node] text:text-is("Jan")', 'fill'), [label])
    const strokes = await page.locator('[data-node] path, [data-node] line').evaluateAll(nodes =>
      nodes.map(node => [node.getBBox().height === 0, node.getAttribute('stroke')]))
    assert.deepEqual(strokes.sort(), [[false, line], [true, '#777777']])
    assert.deepEqual(await paints('#key rect', 'fill'), ['#ffaabb'])
    assert.deepEqual(await paints('#key path, #key line', 'stroke'), [line])
  })

test('a phone wraps the key and uses a team swatch for Bars 1 and a line for the author’s goal', async () => {
  const view = chart(['A', 'B'], [['bar', [8, 6]], ['line', [5, 7], 'Orders promised by the end of the month']],
    '-0.00001 --> 10')
  const key = await show(value(await prepare(view)), palette, 'light', 'compact')
  const text = await key.locator('text').allTextContents()
  assert.equal(text.join(' '), 'Bars 1 Orders promised by the end of the month')
  assert.deepEqual(await paints('#key rect', 'fill'), ['#ffd0aa'])
  assert.deepEqual(await paints('#key path, #key line', 'stroke'), ['#663311'])
  const swatch = await key.locator('rect').boundingBox()
  const line = await key.locator('path, line').boundingBox()
  assert.ok(line.y > swatch.y + swatch.height)
  const bounds = await key.boundingBox()
  const canvas = await page.locator('svg').boundingBox()
  assert.ok(bounds.x >= canvas.x && bounds.x + bounds.width <= canvas.x + 328)
  assert.ok(bounds.y + bounds.height <= canvas.y + canvas.height)
})

test('one series needs no key', async () => {
  const view = chart(['A', 'B'], [['bar', [3, 7]]], '-0.00001 --> 10')
  const key = await show(value(await prepare(view)), { light, dark }, 'light')
  assert.equal(await key.locator('text, rect, path, line').count(), 0)
})
