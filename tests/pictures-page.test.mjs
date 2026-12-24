/** What readers see in a pie, in the camera's copy and in the numbers below it. */
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { value } from './fixtures.mjs'
import { light, ratio, toHex } from './palettes.mjs'
import { paintedPieScene, pieScene, shiftedDrawing } from './pictures-fixtures.mjs'
import { entry, standing } from './pictures-standins.mjs'

const { renderFigure, renderSvg } = await entry('render')
const { encodeIndex } = await entry('payload')
const { compile } = await entry()
const { open } = await import('./gantt-page.mjs')

const figure = (scene = pieScene, theme = 'auto', instanceId = 'calls') =>
  value(renderFigure(scene, { instanceId, theme }))
const face = '[data-node="picture"] .face'
const slice = face + ' path'

test('an authored slice has one style for both its fill and its outline', async (t) => {
  const html = figure(paintedPieScene)
  // HTML parsers discard duplicate attributes before the page can report them.
  const paths = [...html.matchAll(/<path\b[^>]*>/g)]
  assert.equal(paths.length, 8)
  for (const i of [0, 4]) assert.equal(paths[i][0].match(/\sstyle=/g)?.length, 1)
  const page = await open(t, html, { scripts: false })
  const colors = () => page.locator(slice + ':visible').first().evaluate(path => {
    const { fill, stroke } = getComputedStyle(path)
    return [fill, stroke]
  }).then(pair => pair.map(toHex))
  const [fill, stroke] = await colors()
  assert.ok(ratio(fill, '#121816') >= 4.5)
  assert.equal(stroke, '#b00020')
  await page.emulateMedia({ colorScheme: 'dark' })
  const [night, outline] = await colors()
  assert.equal(night, '#0f3d5c')
  assert.ok(ratio(outline, '#141b19') >= 3)
  assert.notEqual(outline, stroke)
})

async function shifted() {
  if (standing) {
    // The stand-in parser only knows pies. Supply the checked form of shiftedDrawing until it lands.
    const { inlined } = await import('../dist/render/picture.js')
    const { platesFor } = await import('../dist/render/plates.js')
    const drawing = {
      viewBox: { x: -10, y: 40, width: 200, height: 100 },
      attributes: { 'font-family': 'system-ui, sans-serif', 'font-size': '16' },
      children: [
        { name: 'rect', attributes: {
          x: '-10', y: '40', width: '200', height: '100',
          fill: 'fill1', stroke: 'stroke', 'stroke-width': '1.25',
        }, children: [] },
        { name: 'text', attributes: {
          x: '90', y: '95', fill: 'ink', 'text-anchor': 'middle',
        }, children: ['Late & lost'] },
      ],
    }
    const colors = new Map([['fill1', 'gateway'], ['ink', 'ink'], ['stroke', 'stroke']])
    const markup = inlined(drawing, 150, colors, platesFor(light, 'light'))
    return '<svg width="150" height="75">' + markup + '</svg>'
  }
  const scene = structuredClone(pieScene)
  const { wide } = scene.layouts
  Object.assign(wide, { width: 150, height: 75, picture: { svg: shiftedDrawing, width: 150, height: 75 } })
  Object.assign(wide.boxes[0], { w: 150, h: 75 })
  return value(renderSvg(scene))
}

test('a shifted view box fills the drawing and its words inherit the root size', async (t) => {
  const page = await open(t, await shifted(), { scripts: false })
  const rect = page.locator('svg rect').last()
  assert.deepEqual(await rect.boundingBox(), await page.locator('svg').boundingBox())
  assert.deepEqual(await page.locator('svg text').evaluate(text =>
    [text.textContent, getComputedStyle(text).fontSize]), ['Late & lost', '16px'])
})

for (const [theme, system, column, layout, fill, ink] of [
  ['auto', 'dark', 1088, 'wide', '#4d59b8', '#edf3f0'],
  ['auto', 'light', 328, 'compact', '#8b9dff', '#121816'],
  ['light', 'dark', 1088, 'wide', '#8b9dff', '#121816'],
  ['dark', 'light', 328, 'compact', '#4d59b8', '#edf3f0'],
]) {
  test(`the ${theme} pie on a ${system} page shows the ${layout} drawing at ${column}px`, async (t) => {
    const page = await open(t, figure(pieScene, theme), { scripts: false, colorScheme: system, column })
    const drawings = page.locator('figure[data-type="picture"] svg[data-layout]')
    assert.deepEqual(await drawings.evaluateAll(svgs => svgs.map(svg => [
      svg.dataset.layout, svg.querySelectorAll('[data-node="picture"]').length,
      svg.querySelectorAll('[data-node="picture"] .face').length,
    ])), [['wide', 1, 1], ['compact', 1, 1]])
    const visible = page.locator('svg[data-layout]:visible')
    assert.equal(await visible.getAttribute('data-layout'), layout)
    const colors = await visible.locator(face).evaluate(group =>
      ['path', 'rect', 'text'].map(tag => getComputedStyle(group.querySelector(tag)).fill))
    assert.deepEqual(colors.map(toHex), [fill, fill, ink])
  })
}

test('without a stylesheet both drawings keep their light colors on a dark page', async (t) => {
  const page = await open(t, figure(), { scripts: false, colorScheme: 'dark' })
  await page.locator('style').evaluateAll(styles => styles.forEach(style => style.remove()))
  const fills = await page.locator(face).evaluateAll(groups =>
    groups.map(group => getComputedStyle(group.querySelector('path')).fill))
  assert.deepEqual(fills.map(toHex), ['#8b9dff', '#8b9dff'])
})

test('forced colors keep the percentages, key and slice outlines visible', async (t) => {
  const page = await open(t, figure(paintedPieScene), { scripts: false })
  await page.emulateMedia({ forcedColors: 'active' })
  const ink = await page.evaluate(() => getComputedStyle(document.body).color)
  const drawing = page.locator('svg:visible ' + face)
  const labels = await drawing.locator('text:visible').evaluateAll(words =>
    words.map(w => getComputedStyle(w).fill))
  assert.deepEqual(labels, Array(8).fill(ink))
  const slices = await drawing.locator('path:visible').evaluateAll(paths => paths.map(path => {
    const { fill, stroke, strokeWidth } = getComputedStyle(path)
    return [fill, stroke, parseFloat(strokeWidth)]
  }))
  assert.equal(slices.length, 4)
  for (const [fill, stroke, width] of slices) {
    assert.notEqual(fill, ink)
    assert.equal(stroke, ink)
    assert.ok(width > 0)
  }
})

async function shop() {
  const source = 'flowchart LR\nsupport[Support]\n%%@relay 1\n%%@view shop "Shop"'
  const root = structuredClone(value(await compile(source)))
  const inside = { type: 'picture', count: 1, name: 'Pie chart' }
  root.nodes[0].inside = inside
  const child = {
    ...pieScene, path: 'shop.support', title: 'Support', picture: { ...pieScene.picture, title: pieScene.title },
  }
  const index = value(encodeIndex({
    version: 1, scope: 'shop',
    views: [
      {
        figureId: 'shop-v0', path: 'shop', title: 'Shop', groups: [], edges: [],
        nodes: [{ id: 'support', inside, outside: false }],
      },
      {
        figureId: 'shop-v1', path: 'shop.support', title: 'Support', groups: [], edges: [],
        type: 'picture', name: 'Pie chart', nodes: [{ id: 'picture', inside: null, outside: false }],
      },
    ],
  }))
  const figures = figure(root, 'auto', 'shop-v0') + figure(child, 'auto', 'shop-v1')
  return '<section data-relay-root="shop">' + figures +
    '<script type="application/json" data-relay-index>' + index + '</script></section>'
}

test('the camera follows the dark system colors as Support opens', async (t) => {
  const page = await open(t, await shop(), { mount: false, reducedMotion: 'no-preference', colorScheme: 'dark' })
  const colors = await page.evaluate(() => {
    const mounted = relay.mountExplorer(document.querySelector('section'))
    if (!mounted.ok) throw new Error(JSON.stringify(mounted.diagnostics))
    const opened = mounted.value.open('shop.support')
    if (!opened.ok) throw new Error(JSON.stringify(opened.diagnostics))
    const copy = document.querySelector('.relay-camera .relay-interior')
    return ['path', 'text'].map(tag => getComputedStyle(copy.querySelector(tag)).fill)
  })
  assert.deepEqual(colors.map(toHex), ['#4d59b8', '#edf3f0'])
})

test('a scriptless pie keeps all shares in a closed table outside the relations', async (t) => {
  const scene = structuredClone(pieScene)
  scene.picture.data.slices = [
    { name: 'Late parcel', value: 198 }, { name: 'Wrong size', value: 101 },
    { name: 'Card declined', value: 1 }, { name: '<b>Other</b> & lost', value: 0 },
  ]
  const html = figure(scene)
  assert.doesNotMatch(html, /data-relay-scene|pie showData/)
  const page = await open(t, html, { scripts: false })
  const details = page.locator('figcaption details.relay-numbers')
  assert.equal(await details.count(), 1)
  assert.equal(await details.evaluate(d => d.open || !!d.closest('.relay-relations')), false)
  const summary = details.locator('summary')
  assert.equal(await summary.innerText(), 'See the numbers')
  await summary.click()
  const table = details.getByRole('table')
  assert.ok(await table.isVisible())
  const rows = await table.evaluate(table =>
    [...table.rows].map(row => [...row.cells].map(cell => cell.innerText)))
  assert.deepEqual(rows, [
    ['Name', 'Value', 'Share'],
    ['Late parcel', '198', '66%'],
    ['Wrong size', '101', '34%'],
    ['Card declined', '1', 'under 1%'],
    ['<b>Other</b> & lost', '0', '0%'],
  ])
})

test('the exported pie names the chart and describes the slices in words', async (t) => {
  const page = await open(t, value(renderSvg(pieScene)), { scripts: false })
  assert.equal(await page.locator('svg > title').textContent(), 'Why customers call')
  const spoken = await page.locator('svg > desc').textContent()
  assert.match(spoken, /Why people called this month\./)
  assert.match(spoken, /Late parcel.*42.*Wrong size.*27.*Card declined.*19.*Something else.*12/s)
})
