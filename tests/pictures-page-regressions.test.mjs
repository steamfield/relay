/** What a marked pie looks like, says and refuses, from its prepared scene to a page. */
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { after, before, test } from 'node:test'
import { prepare } from '@steamfield/relay'
import { renderFigure, renderSvg } from '@steamfield/relay/render'
import { validateScene, encodeIndex } from '@steamfield/relay/payload'
import { describe as describeSummary, renderSheet } from '@steamfield/relay/author'
import { chromium } from 'playwright-core'
import { value } from './fixtures.mjs'
import { ratio, relays, strange, toHex } from './palettes.mjs'
import { paintedPieScene, pieScene, pieView } from './pictures-fixtures.mjs'

const { picturePaint } = await import('../dist/picture/paint.js')
const { repainted } = await import('../dist/color/author.js')
const { inlined } = await import('../dist/render/picture.js')
const { platesFor } = await import('../dist/render/plates.js')
const { summarizeView } = await import('../dist/author/summary.js')
const { light, dark } = await import('../dist/render/ink.js')
const { drawingOf, element } = await import('../dist/picture/drawing/elements.js')
const { arrowhead, track } = await import('../dist/picture/drawing/print.js')
const { parseMarked } = await import('../dist/picture/svg.js')

const css = readFileSync(new URL(import.meta.resolve('@steamfield/relay/figure.css')), 'utf8')
let browser, page
before(async () => {
  browser = await chromium.launch()
  page = await browser.newPage({ viewport: { width: 800, height: 900 } })
})
after(() => browser?.close())

const relay = { light, dark }
const range = { start: 0, end: 7, line: 1, column: 1, endColumn: 8 }
const owned = (...own) => ({ ...pieScene.picture, own: own.map((color) => ({ range, ...color })) })
const colorsOf = (picture, palette = relay) => {
  const { colors, swaps } = picturePaint(picture, palette)
  const roles = Object.fromEntries(['light', 'dark'].map((mode) => [mode, (role) => {
    const color = colors.get(role)
    return typeof color === 'string' ? palette[mode][color] : color[mode]
  }]))
  return { ...roles, swaps }
}
const names = (role, count) => Array.from({ length: count }, (_, i) => role + (i + 1))
const figure = (scene, options = {}) => value(renderFigure(scene, { instanceId: 'pie', theme: 'auto', ...options }))
const show = async (html, media = {}, styles = css) => {
  await page.emulateMedia({ colorScheme: 'light', forcedColors: 'none', media: 'screen', ...media })
  await page.setContent(`<!doctype html><style>${styles}</style><body style="margin:0">${html}`)
}
const shapes = '[data-layout=wide] .face '
const painted = (selector, property) =>
  page.locator(selector).first().evaluate((el, name) => getComputedStyle(el)[name], property).then(toHex)
const withSlices = (slices) => {
  const scene = structuredClone(pieScene)
  scene.picture.data.slices = slices
  return scene
}

test('Relay’s fills and lines are the approved colors, light and dark', () => {
  const { light, dark } = colorsOf(pieScene.picture)
  const read = (mode, role, count) => names(role, count).map(mode).join(' ')
  assert.equal(read(light, 'fill', 12), '#8b9dff #8fdfe6 #ffb0d5 #c9e08f #e4ece8 #f4a6a0 ' +
    '#c5ceff #c7eff3 #ffd8ea #e4f0c7 #f2f6f4 #fad3d0')
  assert.equal(read(dark, 'fill', 12), '#4d59b8 #1d6b74 #8c3768 #4c6420 #53655e #8c3a35 ' +
    '#313a69 #194347 #502941 #30401d #34403c #502b27')
  assert.equal(read(light, 'line', 8), '#36443e #2254b5 #a62a70 #2f7f86 #687f2e #ab5d57 #36443e #2254b5')
  assert.equal(read(dark, 'line', 8), '#a9bbb2 #95baff #ff9ccb #3f8d96 #728a46 #be6c67 #a9bbb2 #95baff')
})

test('a team’s pale and dark colors move until its ink can be read on them', () => {
  const palette = { light: { ...light, gateway: '#1f5f4a', store: '#101010' }, dark: { ...dark, later: '#ffe0f0' } }
  const colors = colorsOf(pieScene.picture, palette)
  for (const mode of ['light', 'dark'])
    for (const role of names('fill', 12))
      assert.ok(ratio(palette[mode].ink, colors[mode](role)) >= 4.5, `${role} in ${mode}`)
})

test('text on a line is paper or ink, whichever reads', () => {
  const { light: day, dark: night } = colorsOf(pieScene.picture, { light, dark: { ...dark, action: '#2254b5' } })
  assert.deepEqual([day('on-line2'), night('on-line2')], ['#ffffff', '#edf3f0'])
})

test('nothing of Relay’s shows in a team’s pie but the green and the red', () => {
  const allowed = ['#c9e08f', '#4c6420', '#f4a6a0', '#8c3a35']
  const scene = { ...pieScene, palette: strange }
  for (const theme of ['light', 'dark']) {
    const drawn = [value(renderSvg(scene, { theme })), figure(scene, { theme })].join('').match(/#[0-9a-f]{6}\b/g)
    assert.deepEqual(drawn.filter((color) => relays.has(color) && !allowed.includes(color)), [])
    assert.ok(drawn.includes(strange[theme].stroke), 'the team’s outline is there')
  }
})

/** The pie as it's drawn when its first slice, or its other lines and words, have this color. */
function drawnWith(own) {
  const role = { ground: /(<path [^>]*fill=)"@fill1"/, text: /(<text [^>]*fill=)"@heading"/, line: /(<path [^>]*stroke=)"@stroke"/ }[own.use]
  const layouts = Object.fromEntries(Object.entries(pieScene.layouts).map(([name, layout]) =>
    [name, { ...layout, picture: { ...layout.picture, svg: layout.picture.svg.replace(role, '$1"@own0"') } }]))
  return { ...pieScene, picture: owned(own), layouts }
}

test('a color that isn’t in either drawing has no warning', () => {
  const scene = { ...pieScene, picture: owned({ name: 'pie12', color: '#0f3d5c', use: 'ground' }) }
  assert.deepEqual(repainted(scene, { palette: relay, swatches: {} }).warnings, [])
})

test('an author’s slice moves only where ink can’t be read on it, with one warning for that mode', () => {
  const scene = drawnWith({ name: 'pie1', color: '#0f3d5c', use: 'ground' })
  const { light: day, dark: night } = colorsOf(scene.picture)
  assert.equal(night('own0'), '#0f3d5c')
  assert.ok(ratio('#121816', day('own0')) >= 4.5)
  assert.deepEqual(repainted(scene, { palette: relay, swatches: {} }).warnings, [{
    code: 'W_CONTRAST', severity: 'warning', range,
    message: 'Relay replaced fill color #0f3d5c in the light still drawing because it was hard to see.',
    repair: 'Choose a color with at least 4.5:1 contrast.',
  }])
})

test('one color that is bad in both modes gives a warning for each, and none when it’s readable', () => {
  const messages = (own) => repainted(drawnWith(own), { palette: relay, swatches: {} })
    .warnings.map(({ message, repair }) => [message, repair])
  const middle = { name: 'pieLegendTextColor', color: '#808080', use: 'text', on: 'paper' }
  assert.deepEqual(messages(middle), [[
    'Relay replaced text color #808080 in the light still drawing because it was hard to see.',
    'Choose a color with at least 4.5:1 contrast.',
  ], [
    'Relay replaced text color #808080 in the dark still drawing because it was hard to see.',
    'Choose a color with at least 4.5:1 contrast.',
  ]])
  assert.deepEqual(messages({ name: 'pieStrokeColor', color: '#ffffff', use: 'line' }), [[
    'Relay replaced line color #ffffff in the light still drawing because it was hard to see.',
    'Choose a color with at least 3:1 contrast.',
  ]])
})

test('white legend text becomes ink on white paper and stays white on dark paper', () => {
  const { light: day, dark: night } = colorsOf(owned({ name: 'pieLegendTextColor', color: '#fff', use: 'text', on: 'paper' }))
  assert.deepEqual([day('own0'), night('own0')], ['#121816', '#ffffff'])
})

test('an author’s area keeps its color, and text on it follows, also text written before it', () => {
  const picture = owned(
    { name: 'label', color: '#111111', use: 'text', on: 'own1' },
    { name: 'area', color: '#0a0a0a', use: 'area' },
  )
  const { light: day, swaps } = colorsOf(picture)
  assert.equal(day('own1'), '#0a0a0a')
  assert.equal(day('own0'), '#ffffff')
  assert.deepEqual(swaps, [{ role: 'own0', own: 0, mode: 'light' }, { role: 'own0', own: 0, mode: 'dark' }])
})

test('a sheet painted again in a team’s colors warns about the author’s color again', () => {
  const view = {
    id: 'pie', range, fence: range, fit: { kind: 'fits' }, notes: [],
    scene: paintedPieScene,
  }
  const sheet = value(renderSheet([{ id: 'pie', path: 'calls', views: [view], html: '' }], { colors: { light: { ink: '#000000' }, dark: { ink: '#ffffff' } } }))
  assert.deepEqual(sheet.warnings.map(({ message }) => message), [
    'Relay replaced fill color #0f3d5c in the light still drawing because it was hard to see.',
    'Relay replaced line color #b00020 in the dark still drawing because it was hard to see.',
  ])
  assert.match(sheet.html, / · Pie chart · 513 x 248</)
})

test('a slice with an authored fill and outline has one style and shows both, light and dark', async () => {
  const html = figure(paintedPieScene)
  const slice = html.match(/<path [^>]*data-fill="own"[^>]*>/)[0]
  assert.equal(slice.match(/ style=/g).length, 1)
  await show(html)
  const day = [await painted(shapes + 'path[transform]', 'fill'), await painted(shapes + 'path[stroke]', 'stroke')]
  await page.emulateMedia({ colorScheme: 'dark' })
  const night = [await painted(shapes + 'path[transform]', 'fill'), await painted(shapes + 'path[stroke]', 'stroke')]
  assert.deepEqual([day[1], night[0]], ['#b00020', '#0f3d5c'])
  assert.ok(ratio('#121816', day[0]) >= 4.5 && ratio(dark.paper, night[1]) >= 3)
  // Relay's own fill beside the author's outline keeps the usual names.
  assert.match(html, /<path [^>]*style="--own:#8fdfe6;--own-dark:#1d6b74/)
})

test('a drawing whose view box starts elsewhere fills its box, and its words keep the size of the root', async () => {
  const { colors } = picturePaint(pieScene.picture, relay)
  const drawing = {
    viewBox: { x: -10, y: 40, width: 200, height: 100 },
    attributes: { 'font-family': 'system-ui, sans-serif', 'font-size': '20' },
    children: [
      { name: 'rect', attributes: { x: '-10', y: '40', width: '200', height: '100', fill: 'fill1' }, children: [] },
      { name: 'text', attributes: { x: '90', y: '95', fill: 'ink' }, children: ['Late & <b>lost</b>'] },
    ],
  }
  await show(`<svg width="400" height="200">${inlined(drawing, 400, colors, platesFor(light, 'light'))}</svg>`)
  const { x, y, width, height } = await page.locator('rect').boundingBox()
  assert.deepEqual([x, y, width, height].map(Math.round), [0, 0, 400, 200])
  assert.equal(await page.locator('text').evaluate((el) => getComputedStyle(el).fontSize), '20px')
  assert.equal(await page.locator('text').textContent(), 'Late & <b>lost</b>')
  assert.equal(await page.locator('b').count(), 0)
})

test('one drawing follows the system, a forced theme and the camera’s copy, and is light without a stylesheet', async () => {
  const html = figure(pieScene)
  await show(html, { colorScheme: 'dark' }, '')
  assert.equal(await painted(shapes + 'path[transform]', 'fill'), '#8b9dff')
  await show(html)
  assert.equal(await painted(shapes + 'path[transform]', 'fill'), '#8b9dff')
  await page.emulateMedia({ colorScheme: 'dark' })
  assert.equal(await painted(shapes + 'path[transform]', 'fill'), '#4d59b8')
  assert.equal(await painted(shapes + 'path[stroke]', 'stroke'), '#a9bbb2')
  await page.evaluate(() => {
    const camera = Object.assign(document.createElement('div'), { className: 'relay-camera', id: 'copy' })
    camera.dataset.theme = 'auto'
    const copy = camera.appendChild(document.querySelector('[data-layout=wide]').cloneNode(true))
    // The camera takes the names off its copy.
    for (const el of [copy, ...copy.querySelectorAll('*')])
      for (const name of ['data-node', 'data-layout']) el.removeAttribute(name)
    document.body.append(camera)
  })
  assert.equal(await painted('#copy path[transform]', 'fill'), '#4d59b8')
  await page.locator('#copy').evaluate((el) => (el.dataset.theme = 'light'))
  await page.emulateMedia({ forcedColors: 'active' })
  const copied = await painted('#copy svg > rect', 'fill')
  assert.equal(await painted('#copy path[transform]', 'fill'), copied)
  assert.ok(ratio(await painted('#copy text', 'fill'), copied) >= 4.5)
  await show(figure(pieScene, { theme: 'light' }), { colorScheme: 'dark' })
  assert.equal(await painted(shapes + 'path[transform]', 'fill'), '#8b9dff')
  await show(figure(pieScene, { theme: 'dark' }))
  assert.equal(await painted(shapes + 'path[transform]', 'fill'), '#4d59b8')
})

test('in forced colors slices keep an outline and every word can be read, in a light figure on a dark system too', async () => {
  for (const theme of ['auto', 'light']) {
    await show(figure(paintedPieScene, { theme }), { forcedColors: 'active', colorScheme: 'dark' })
    const paper = await painted('[data-layout=wide] > rect', 'fill')
    assert.equal(await painted(shapes + 'path[transform]', 'fill'), paper)
    assert.ok(ratio(await painted(shapes + 'path[stroke]', 'stroke'), paper) >= 4.5, 'outline in ' + theme)
    assert.ok(ratio(await painted(shapes + 'text', 'fill'), paper) >= 4.5, 'text in ' + theme)
  }
})

test('in forced colors a track is one line and its arrowhead is solid', async () => {
  const { colors } = picturePaint(pieScene.picture, relay)
  const gap = element('rect', { x: 40, y: 0, width: 19, height: 7, fill: 'paper' })
  const marks = drawingOf(100, 100, track('M0,10L80,10', 'fill2') +
    arrowhead(90, 10, 'right') + arrowhead(90, 30, 'right', 'line2') + gap)
  const markup = inlined(parseMarked(marks.svg, 0), 100, colors, platesFor(light, 'light'))
  await show(`<div class="relay-figure" data-theme="auto"><svg><g data-node="picture">${markup}</g></svg></div>`, {
    forcedColors: 'active',
  })
  const [band, line, tip, colored] = await page.locator('path').evaluateAll((paths) =>
    paths.map((path) => [getComputedStyle(path).stroke, getComputedStyle(path).fill, getComputedStyle(path).strokeWidth]))
  assert.equal(band[0], 'none')
  assert.equal(line[0], 'rgb(0, 0, 0)')
  assert.equal(tip[1], 'rgb(0, 0, 0)')
  assert.deepEqual([colored[0], colored[2]], ['rgb(0, 0, 0)', '1.25px'])
  assert.equal(await page.locator('rect').last().evaluate((cut) => getComputedStyle(cut).fill), 'rgb(255, 255, 255)')
})

test('in forced colors words in a span or without a color of their own can be read', async () => {
  const { colors } = picturePaint(paintedPieScene.picture, relay)
  const word = (name, fill, children) => ({ name, attributes: fill ? { fill } : {}, children })
  const drawing = {
    viewBox: { x: 0, y: 0, width: 100, height: 100 },
    attributes: {},
    children: [word('g', 'fill1', [word('text', '', ['Plain ', word('tspan', 'own0', ['span'])])])],
  }
  const markup = inlined(drawing, 100, colors, platesFor(light, 'light'))
  await show(`<div class="relay-figure" data-theme="auto"><svg><g data-node="picture">${markup}</g></svg></div>`, {
    forcedColors: 'active',
  })
  assert.deepEqual([await painted('text', 'fill'), await painted('tspan', 'fill')], ['#000000', '#000000'])
})

test('the page has one drawn part with one face in each layout', () => {
  const html = figure(pieScene)
  assert.equal(html.match(/data-node="picture"/g).length, 2)
  assert.equal(html.match(/class="face"/g).length, 2)
  assert.match(html, /<figure [^>]*data-type="picture"/)
})

test('the numbers are in a closed table, with a small share, a zero and names as text', async () => {
  const scene = withSlices([
    { name: 'Late <b>parcel</b> & co', value: 996 }, { name: 'Rare', value: 4 }, { name: 'Never', value: 0 },
  ])
  scene.accessible = { description: 'Calls by <reason>.' }
  await show(figure(scene))
  const details = page.locator('figcaption > details.relay-numbers')
  assert.equal(await details.evaluate((el) => el.open), false)
  assert.equal(await details.locator('summary').textContent(), 'See the numbers')
  await details.locator('summary').click()
  assert.deepEqual(await details.locator('tr').evaluateAll((rows) => rows.map((row) => [...row.cells].map((c) => c.innerText))), [
    ['Name', 'Value', 'Share'],
    ['Late <b>parcel</b> & co', '996', '100%'],
    ['Rare', '4', 'under 1%'],
    ['Never', '0', '0%'],
  ])
  assert.equal(await page.locator('figcaption > p', { hasText: 'Calls by <reason>.' }).count(), 1)
  assert.equal(await page.locator('.relay-relations').count(), 0)
  assert.equal(await page.locator('b').count(), 0)
})

test('the table has no rules, and one name too long for a phone scrolls in its own box', async () => {
  await page.setViewportSize({ width: 328, height: 900 })
  await show(figure(withSlices([{ name: 'W'.repeat(80), value: 1 }])))
  await page.locator('summary').click()
  const widths = await page.locator('table, tr, th, td').evaluateAll((all) =>
    all.flatMap((el) => ['Top', 'Right', 'Bottom', 'Left'].map((side) => getComputedStyle(el)[`border${side}Width`])))
  assert.deepEqual([...new Set(widths)], ['0px'])
  const [inner, pageWidth] = await page.evaluate(() => {
    const box = document.querySelector('.relay-numbers > div')
    return [box.scrollWidth > box.clientWidth, document.documentElement.scrollWidth]
  })
  await page.setViewportSize({ width: 800, height: 900 })
  assert.deepEqual([inner, pageWidth], [true, 328])
})

test('a file on its own has a title and says the numbers', () => {
  const svg = value(renderSvg(pieScene))
  assert.match(svg, /<title id="relay-title">Why customers call<\/title>/)
  assert.match(svg, /<desc id="relay-desc">Why people called this month\. Late parcel: 42, 42%\. Wrong size: 27, 27%\. Card declined: 19, 19%\. Something else: 12, 12%\.<\/desc>/)
  assert.match(value(renderSvg({ ...pieScene, title: '' })), /<title id="relay-title">Pie chart<\/title>/)
})

test('a chart inside a part is headed by its own title', () => {
  const scene = { ...pieScene, title: 'Support', picture: { ...pieScene.picture, title: 'Why customers call' } }
  assert.match(figure(scene), /<figcaption><strong>Why customers call<\/strong>/)
})

test('printing shows the wide drawing only', async () => {
  await show(figure(pieScene), { media: 'print' })
  assert.deepEqual(
    await page.locator('.relay-map > svg').evaluateAll((all) => all.map((el) => getComputedStyle(el).display)),
    ['block', 'none'],
  )
})

test('a summary names the kind and counts no parts', () => {
  const view = { scene: pieScene, range, fit: { kind: 'fits' }, notes: [] }
  const summary = summarizeView(view)
  assert.deepEqual([summary.type, summary.picture, summary.parts], ['picture', 'pie', 0])
  const text = describeSummary('shop.md', { diagrams: [[summary]], parts: 0, column: 720, findings: [], message: '' })
  assert.match(text, /1 diagram, 0 parts/)
  assert.match(text, /calls +Pie chart +513 x 248 +phone 248 x 424/)
})

test('a scene is taken as it is', () => {
  assert.deepEqual(value(validateScene(pieScene)), pieScene)
})

for (const [what, change] of [
  ['another part', (scene) => (scene.nodes[0].id = 'pie')],
  ['a second part', (scene) => scene.nodes.push({ ...scene.nodes[0], id: 'other' })],
  ['a part with another name', (scene) => (scene.nodes[0].label = 'Timeline')],
  ['a part with a link', (scene) => (scene.nodes[0].href = 'https://example.com')],
  ['a part that opens something', (scene) => (scene.nodes[0].inside = { type: 'flowchart', count: 1 })],
  ['a box of another size', (scene) => (scene.layouts.wide.boxes[0].w = 600)],
  ['a drawing of another size', (scene) => (scene.layouts.compact.picture.width = 300)],
  ['a layout without a drawing', (scene) => delete scene.layouts.compact.picture],
  ['a legend', (scene) => (scene.legend = [{ label: 'Hot', paint: {} }])],
  ['a picture without what it says', (scene) => delete scene.picture],
  ['a picture on a flowchart', (scene) => delete scene.type],
  ['a drawing with unknown markup', (scene) => (scene.layouts.wide.picture.svg = '<svg><script/></svg>')],
  ['words in the color of a slice', (scene) => {
    scene.picture.own = [{ name: 'pie1', color: '#0f3d5c', use: 'ground', range }]
    scene.layouts.wide.picture.svg = scene.layouts.wide.picture.svg.replace(/"@[\w-]+"/, '"@text-own0"')
  }],
  ['a text that lies on itself', (scene) => {
    scene.picture.own = [{ name: 'pieLegendTextColor', color: '#0f3d5c', use: 'text', on: 'own0', range }]
  }],
  ['a drawing that isn’t text', (scene) => (scene.layouts.wide.picture.svg = 1)],
  ['a drawing behind an accessor', (scene) =>
    Object.defineProperty(scene.layouts.wide, 'picture', { enumerable: true, get: () => pieScene.layouts.wide.picture })],
])
  test(`a scene with ${what} is refused`, () => {
    const scene = structuredClone(pieScene)
    change(scene)
    const read = validateScene(scene)
    assert.equal(read.ok, false)
    assert.deepEqual(read.diagnostics.map(({ code }) => code), ['E_PAYLOAD'])
    assert.equal(renderSvg(scene, { colors: {} }).ok, false)
  })

test('a palette from an older build is refused', () => {
  const { waitingHatch, ...older } = light
  assert.equal(validateScene({ ...pieScene, palette: { light: older, dark } }).diagnostics[0].code, 'E_PAYLOAD')
})

const pie = { type: 'picture', count: 1, name: 'Pie chart' }
const node = { id: 'picture', inside: null, outside: false }
const index = (inside = pie, child = {}) => ({
  version: 1, scope: 'shop',
  views: [
    { figureId: 'shop-v0', path: 'shop', title: 'Shop', nodes: [{ id: 'support', inside, outside: false }], groups: [], edges: [] },
    { type: 'picture', name: 'Pie chart', figureId: 'shop-v1', path: 'shop.support', title: 'Support',
      nodes: [node], groups: [], edges: [], ...child },
  ],
})
test('an index carries the name of a picture', () => {
  assert.ok(value(encodeIndex(index())).includes('"inside":{"type":"picture","count":1,"name":"Pie chart"}'))
})
for (const [what, input] of [
  ['another name than its child’s', index({ ...pie, name: 'Timeline' })],
  ['a name on a flowchart', index({ type: 'flowchart', count: 1, name: 'Pie chart' })],
  ['no name on the part', index({ type: 'picture', count: 1 })],
  ['no name on the picture', index(pie, { name: undefined })],
  ['a count of 2', index({ ...pie, count: 2 })],
  ['a second part', index(pie, { nodes: [node, { ...node, id: 'more' }] })],
  ['a part of a picture that opens something', index(pie, { nodes: [{ ...node, inside: pie }] })],
])
  test(`an index with ${what} is refused`, () => {
    assert.equal(encodeIndex(input).diagnostics?.[0].code, 'E_PAYLOAD')
  })

test('shares are right for the largest numbers there are', async () => {
  const scene = withSlices([{ name: 'A', value: Number.MAX_VALUE }, { name: 'B', value: Number.MAX_VALUE }])
  assert.match(value(renderSvg(scene)), /A: 1\.7976931348623157e\+308, 50%\. B: 1\.7976931348623157e\+308, 50%\./)
})

test('shares round as the drawing’s percentages do', () => {
  const shares = (...values) => {
    const scene = withSlices(values.map((value, i) => ({ name: 'S' + i, value })))
    return [...value(renderSvg(scene)).matchAll(/S\d: \d+, ([^.]+)\./g)].map(([, share]) => share)
  }
  assert.deepEqual(shares(1, 1, 98), ['1%', '1%', '98%'])
  assert.deepEqual(shares(19, 181), ['10%', '91%'])
})

test('an outline without a width has no warning about its color', () => {
  const scene = { ...structuredClone(pieScene), picture: owned({ name: 'pieOuterStrokeColor', color: '#ffffff', use: 'line' }) }
  for (const { picture } of Object.values(scene.layouts)) picture.svg = picture.svg.replace('</svg>',
    '<circle cx="124" cy="124" r="112" fill="none" stroke="@own0" stroke-width="0"/></svg>')
  assert.match(scene.layouts.wide.picture.svg, /stroke="@own0" stroke-width="0"/)
  assert.deepEqual(repainted(scene, { palette: relay, swatches: {} }).warnings, [])
})

test('a slice without an outline has one in forced colors', async () => {
  const options = { pieStrokeWidth: 0, pieOuterStrokeWidth: 0 }
  const scene = value(await prepare({ ...pieView, picture: { ...pieView.picture, options } }))
  const widths = () => page.locator(shapes + 'path[stroke]').evaluateAll(paths =>
    paths.map(path => getComputedStyle(path).strokeWidth))
  await show(figure(scene))
  assert.deepEqual(await widths(), Array(4).fill('0px'))
  await show(figure(scene), { forcedColors: 'active' })
  assert.deepEqual(await widths(), Array(4).fill('1.25px'))
  assert.equal(await page.locator(shapes + 'circle').count(), 0)
  // The camera's copy has no names.
  await page.locator('[data-layout=wide] [data-node]').evaluate((el) => el.removeAttribute('data-node'))
  assert.deepEqual(await widths(), Array(4).fill('1.25px'))
})

test('the numbers can be read on a page with its own colors for tables', async () => {
  const host = 'table { color: #222; background: white } td, th { color: #222 } details { background: white }'
  await show(figure(pieScene, { theme: 'dark' }), {}, host + css)
  for (const part of ['.relay-numbers', '.relay-numbers table'])
    assert.equal(await page.locator(part).evaluate((el) => getComputedStyle(el).backgroundColor), 'rgba(0, 0, 0, 0)')
  const cell = page.locator('.relay-numbers td').first()
  const [text, ground] = await cell.evaluate((el) => [getComputedStyle(el).color, getComputedStyle(el).backgroundColor])
  assert.ok(ratio(toHex(text), toHex(ground)) >= 4.5, text + ' on ' + ground)
})

test('new colors don’t read a picture before it’s checked', () => {
  const scene = structuredClone(pieScene)
  let reads = 0
  Object.defineProperty(scene.picture, 'own', { enumerable: true, get: () => (reads++, []) })
  const result = renderSvg(scene, { colors: {} })
  assert.equal(result.ok, false)
  assert.deepEqual([result.diagnostics[0].code, reads], ['E_PAYLOAD', 0])
  const { picture, ...rest } = scene
  const hidden = Object.defineProperty({ ...rest, styles: {} }, 'picture', { enumerable: true, get: () => picture })
  assert.deepEqual([renderSvg(hidden, { colors: {} }).ok, reads], [false, 0])
})

test('a file drawn in its own colors doesn’t copy a picture before it’s checked', () => {
  let reads = 0
  const { picture, ...rest } = pieScene
  const hidden = Object.defineProperty({ ...rest, styles: {} }, 'picture', { enumerable: true, get: () => (reads++, picture) })
  assert.deepEqual([renderSvg(hidden).ok, reads], [false, 0])
})
