/** Give a prepared diagram the colors an author wrote, without going through the style parser. */
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { after, before, test } from 'node:test'
import { chromium } from 'playwright-core'
import { compile } from '@steamfield/relay'
import { renderSheet } from '@steamfield/relay/author'
import { renderFigure, renderSvg } from '@steamfield/relay/render'
import { value } from './fixtures.mjs'
import { scene as story } from './nested-fixtures.mjs'
import { scene as conversation } from './sequence-fixtures.mjs'
import { toHex } from './palettes.mjs'

const css = readFileSync(new URL(import.meta.resolve('@steamfield/relay/figure.css')), 'utf8')
let browser, plain
before(async () => {
  browser = await chromium.launch()
  plain = value(await compile(`flowchart LR
shop[Shop] o--> pay[Payments] --> db[(Orders)] --> q[Tasks]
%%@relay 1
%%@kind q queue`))
})
after(() => browser?.close())

const range = { start: 78, end: 85, line: 5, column: 22 }
const written = (color, start = 78, origin = 'broken') => ({
  color, origin, range: { ...range, start, end: start + color.length, column: start - 56 },
})
const red = { fill: written('#f4a6a0') }

function styled(scene, parts = {}, { groups = {}, links = {}, grounds = {}, legend = [] } = {}) {
  const map = (values) => new Map(Object.entries(values))
  const styles = { parts: map(parts), groups: map(groups), links: map(links), grounds: map(grounds), legend }
  return { ...structuredClone(scene), styles }
}

const svg = (scene, theme = 'light', colors = {}) => value(renderSvg(scene, { theme, colors }))
const figure = (scene, options) => value(renderFigure(scene, { instanceId: 'shop', ...options }))
function sheet(scene, options = { colors: {} }) {
  const view = { id: 'shop', scene, range, fence: range, fit: { kind: 'fits' }, notes: [] }
  return value(renderSheet([{ id: 'root', path: scene.path, html: '', views: [view] }], options))
}

async function show(t, markup, colorScheme = 'light') {
  const page = await browser.newPage({ colorScheme, javaScriptEnabled: false })
  t.after(() => page.close())
  await page.setContent(markup)
  return page
}

const fills = (page, selector) => page.locator(selector).evaluateAll((els) =>
  els.map((e) => e.getAttribute('fill')))
const inks = (page, selector) => page.locator(selector).evaluateAll((els) =>
  els.map((e) => getComputedStyle(e).fill)).then((colors) => colors.map(toHex))

test('an offline SVG prints the authored fill over the face, with its own outline and text', async (t) => {
  const pay = { fill: written('#8c0000'), line: written('#555555', 93), text: written('#ffffff', 107) }
  const page = await show(t, svg(styled(plain, { pay })).replaceAll(/ style="[^"]*"/g, ''))
  const part = '[data-node="pay"]'
  assert.deepEqual(await fills(page, part + ' rect[fill]:not([fill="none"])'), ['#ffffff', '#8c0000'])
  assert.deepEqual(await fills(page, part + ' text'), ['#ffffff'])
  assert.equal(await page.locator(part + ' [stroke="#555555"]').count(), 1)
})

test('dark mode chooses dark ink on the pale red in the approved still', async (t) => {
  const page = await show(t, svg(styled(plain, { pay: red }), 'dark'))
  assert.deepEqual(await fills(page, '[data-node="pay"] text'), ['#121816'])
})

test('a painted gateway keeps its dark plate and icon, with the author color at the edge', async (t) => {
  const scene = value(await compile('flowchart LR\na[Edge] --> b[API]\n%%@relay 1\n%%@kind a gateway'))
  const page = await show(t, svg(styled(scene, { a: red })))
  assert.deepEqual(await fills(page, '[data-node="a"] rect:not([fill="none"])'), ['#f4a6a0', '#121816'])
  assert.deepEqual(await fills(page, '[data-node="a"] text'), ['#ffffff'])
  assert.ok(await page.locator('[data-node="a"] path').count())
})

test('a diamond in a story shows the author color behind its plain face', async (t) => {
  const scene = value(await compile('flowchart LR\na --> d{Open?}\n%%@relay 1\n%%@step first "Choose"'))
  const page = await show(t, svg(styled(scene, { d: red })))
  assert.deepEqual(await fills(page, '[data-node="d"] path:not([fill="none"])'), ['#f4a6a0', '#ffffff'])
})

test('the author can color the names while Running stays blue and Failed stays red', async (t) => {
  const scene = value(await compile(`flowchart LR
a[API] --> b[Bank]
%%@relay 1
%%@step ask "Ask"
%%@state a running
%%@state b failed`))
  const label = { text: written('#551166') }
  const page = await show(t, svg(styled(scene, { a: label, b: label })))
  assert.deepEqual(await fills(page, '[data-node="a"] text'), ['#551166', '#2254b5'])
  assert.deepEqual(await fills(page, '[data-node="b"] text'), ['#551166', '#b13833'])
})

test('a group gets its own ground and outline', async (t) => {
  const groups = { backend: { ...red, line: written('#777777', 93) } }
  const page = await show(t, svg(styled(story, {}, { groups })))
  const group = page.locator('[data-group="backend"]')
  assert.equal(await group.locator('rect[fill="#f4a6a0"]').count(), 1)
  assert.equal(await group.locator('rect[stroke="#777777"]').count(), 1)
})

test('the line, open circle and arrowhead take the same authored stroke', async (t) => {
  const links = { 'shop>pay': { line: written('#776688') } }
  const page = await show(t, svg(styled(plain, {}, { links })))
  const colors = await page.evaluate(() => {
    const style = (selector) => getComputedStyle(document.querySelector(selector))
    const ends = '[data-terminal="shop>pay"] '
    return [style('[data-route="shop>pay"] path').stroke, style(ends + 'circle').stroke,
      style(ends + 'path').fill, style('[data-route="pay>db"] path').stroke]
  })
  assert.deepEqual(colors.map(toHex), ['#776688', '#776688', '#776688', '#121816'])
})

test('a sequence box and the ground behind its messages take separate fills', async (t) => {
  const s = styled(conversation, {}, {
    groups: { team: red }, grounds: { 'item-1': { fill: written('#ccddaa') } },
  })
  s.sequence.items = [{ type: 'ground', key: 'item-1', items: s.sequence.items }]
  s.groups = [{ id: 'team', label: '', nodes: ['checkout', 'payments'], inside: null }]
  s.nodes[0].group = s.nodes[1].group = 'team'
  for (const { width, height, groups, sequence } of Object.values(s.layouts)) {
    sequence.grounds = [{ id: 'item-1', x: 4, y: 64, w: width - 8, h: height - 68 }]
    groups.push({
      id: 'team', x: 1, y: 0, w: width === 720 ? 446 : 214, h: 62, headingX: 1, headingY: 12, headingWidth: 0,
    })
  }
  const page = await show(t, svg(s))
  assert.equal(await page.locator('[data-group="team"] rect[fill="#f4a6a0"]').count(), 1)
  assert.equal(await page.locator('rect[y="64"][fill="#ccddaa"]').count(), 1)
})

function warning(warnings, color, mode, place) {
  assert.equal(warnings.length, 1)
  const [note] = warnings
  assert.deepEqual([note.code, note.severity, note.range], ['W_CONTRAST', 'warning', color.range])
  assert.ok(note.message.toLowerCase().includes(color.color), note.message)
  assert.match(note.message, mode)
  assert.match(note.message, place)
  assert.ok(note.repair)
}

const whiteOnRed = { fill: written('#8c0000'), text: written('#ffffff', 102) }

test('white on dark red stays white without a contrast warning in a still', async (t) => {
  const result = sheet(styled(plain, { pay: whiteOnRed }))
  assert.deepEqual(result.warnings, [])
  const page = await show(t, result.pictures[0].html)
  assert.deepEqual(await fills(page, '[data-node="pay"] text'), ['#ffffff'])
})

test('one class on two story parts swaps white only on the light face and warns once', async (t) => {
  const s = styled(story, { api: whiteOnRed, shop: whiteOnRed })
  const result = sheet(s)
  warning(result.warnings, whiteOnRed.text, /light/i, /story/i)
  const page = await show(t, result.pictures[0].html)
  const names = '[data-node="shop"] text, [data-node="api"] text'
  assert.deepEqual(await fills(page, names), ['#121816', '#121816'])
  await page.setContent(svg(s, 'dark'))
  assert.deepEqual(await fills(page, names), ['#ffffff', '#ffffff'])
})

test('a #333333 outline switches to Relay’s line only on dark paper', async (t) => {
  const line = written('#333333')
  const s = styled(plain, { pay: { line } })
  const result = sheet(s, { theme: 'dark', colors: {} })
  warning(result.warnings, line, /dark/i, /still|plain/i)
  const page = await show(t, result.pictures[0].html)
  assert.equal(await page.locator('[data-node="pay"] [stroke="#96a8a1"]').count(), 1)
  await page.setContent(svg(s))
  assert.equal(await page.locator('[data-node="pay"] [stroke="#333333"]').count(), 1)
})

test('text crosses 4.5 to 1 between #767676 and #777777 on white', async (t) => {
  const onWhite = (color) => ({ fill: written('#ffffff'), text: written(color, 102, color) })
  const page = await show(t, svg(styled(plain, { shop: onWhite('#767676'), pay: onWhite('#777777') })))
  assert.deepEqual(await fills(page, '[data-node="shop"] text'), ['#767676'])
  assert.deepEqual(await fills(page, '[data-node="pay"] text'), ['#121816'])
})

test('lines cross 3 to 1 between #949494 and #959595 on white', async (t) => {
  const s = styled(plain, {
    shop: { line: written('#949494') }, pay: { line: written('#959595', 94, 'pay') },
  })
  const page = await show(t, svg(s))
  assert.equal(await page.locator('[data-node="shop"] [stroke="#949494"]').count(), 1)
  assert.equal(await page.locator('[data-node="pay"] [stroke="#63726c"]').count(), 1)
})

test('a part with identical fill, text and outline still has a readable name and boundary', async (t) => {
  const same = { fill: written('#ffffff'), line: written('#ffffff', 94), text: written('#ffffff', 109) }
  const page = await show(t, svg(styled(plain, { pay: same })))
  assert.deepEqual(await fills(page, '[data-node="pay"] text'), ['#121816'])
  assert.equal(await page.locator('[data-node="pay"] [stroke="#63726c"]').count(), 1)
})

const other = { light: { paper: '#fff0e0' }, dark: { paper: '#000000' } }
const alpha = { fill: written('#ff000080') }

test('a sheet warns about a line that passed on white but fails on its new paper', () => {
  const line = written('#949494')
  const s = styled(plain, { pay: { line } })
  assert.deepEqual(sheet(s).warnings, [])
  warning(sheet(s, { colors: other }).warnings, line, /light/i, /still|plain/i)
})

test('the player gets opaque fills mixed with each host paper and no written styles', () => {
  const s = styled(story, { shop: alpha })
  for (const [colors, light, dark] of [[{}, '#ff7f7f', '#8a0d0c'], [other, '#ff7870', '#800000']]) {
    const html = figure(s, { colors })
    const saved = JSON.parse(html.match(/<script[^>]*data-relay-scene[^>]*>(.*?)<\/script>/s)[1])
    assert.deepEqual(saved.nodes[0].paint?.fill, { light, dark })
    assert.ok(!Object.hasOwn(saved, 'styles'))
  }
})

test('a sheet mixes the original alpha again only when given new colors', async (t) => {
  const s = styled(plain, { shop: alpha })
  s.nodes[0].paint = { fill: { light: '#ff7f7f', dark: '#8a0d0c' } }
  const page = await show(t, sheet(s, { colors: other }).pictures[0].html)
  assert.equal(await page.locator('[data-node="shop"] [fill="#ff7870"]').count(), 1)
  await page.setContent(sheet(s, {}).pictures[0].html)
  assert.equal(await page.locator('[data-node="shop"] [fill="#ff7f7f"]').count(), 1)
})

test('an unrecognized swatch leaves no stale paint when the host changes', async (t) => {
  const s = styled(plain, { shop: { swatch: { name: 'outage', range } } })
  s.nodes[0].paint = { fill: { light: '#f4a6a0', dark: '#8c3a35' } }
  assert.match(value(renderSvg(s)), /fill="#f4a6a0"/)
  const page = await show(t, svg(s))
  assert.deepEqual(await fills(page, '[data-node="shop"] rect'), ['#ffffff'])
})

test('a red store leaves the job key and gets a plain swatch on the next row', async (t) => {
  const legend = [{ label: 'Down right now', color: red }]
  const page = await show(t, svg(styled(plain, { db: red }, { legend })))
  const key = page.locator('[data-legend]')
  assert.deepEqual(await key.locator('text').allTextContents(), [
    'does work', 'background work', 'Down right now',
  ])
  const ys = await key.locator('text').evaluateAll((els) => els.map((e) => e.getBoundingClientRect().y))
  assert.equal(ys[2] - ys[1], 32)
  const sample = await key.locator('rect[fill="#f4a6a0"]').evaluateAll((els) => els.map((e) => {
    const { width, height, x, y } = e.getBoundingClientRect()
    const outline = e.parentElement.querySelector('rect[stroke]').getBoundingClientRect()
    return [width, height, x - outline.x, y - outline.y]
  }))
  assert.deepEqual(sample, [[30, 20, 4, 4]])
})

test('a line alone leaves the store in the job key', async (t) => {
  const page = await show(t, svg(styled(plain, { db: { line: written('#777777') } })))
  assert.ok(await page.locator('[data-node="db"] [stroke="#777777"]').count())
  assert.ok((await page.locator('[data-legend] text').allTextContents()).includes('keeps data'))
})

test('an author key works alone and keeps its words literal', async (t) => {
  const label = 'Down <now> & waiting'
  const page = await show(t, svg(styled(story, { shop: red }, { legend: [{ label, color: red }] })))
  assert.deepEqual(await page.locator('[data-legend] text').allTextContents(), [label])
  assert.equal(await page.locator('[data-legend] rect[fill="#f4a6a0"]').count(), 1)
})

const href = 'https://example.org/shop?one=1&two=2'
test('the name is a web link in both scriptless drawings and in the exported SVG', async (t) => {
  const s = structuredClone(plain)
  s.nodes[0].href = href
  const page = await show(t, figure(s) + value(renderSvg(s)))
  const links = await page.locator('svg a').evaluateAll((anchors) => anchors.map((a) =>
    [a.textContent, a.getAttribute('href'), a.getAttribute('rel'), a.querySelector('rect,path') === null]))
  assert.deepEqual(links, Array(3).fill(['Shop', href, 'noopener noreferrer', true]))
})

test('when a part opens, its web link moves to the text below the drawing', async (t) => {
  const s = structuredClone(story)
  s.nodes[0].href = href
  s.nodes[0].inside = { type: 'flowchart', count: 2 }
  const page = await show(t, figure(s))
  assert.equal(await page.locator('svg a').count(), 0)
  assert.deepEqual(await page.locator('figcaption a').evaluateAll((els) =>
    els.map((e) => e.getAttribute('href'))), [href])
  assert.ok((await page.locator('[data-node="shop"] text').allTextContents()).includes('2 inside'))
})

function prepared() {
  const s = styled(plain, { pay: { swatch: { name: 'outage', range } } })
  s.nodes[1].paint = {
    fill: { light: '#f4a6a0', dark: '#8c3a35' },
    line: { light: '#333333', dark: '#aaaacc' },
    text: { light: '#121816', dark: '#ffffff' },
  }
  return s
}

const pay = '[data-layout="wide"] [data-node="pay"]'
const own = pay + ' [data-fill="own"]:not(text)'

for (const [theme, system, expected] of [
  ['light', 'dark', ['#f4a6a0', '#121816', '#333333']],
  ['dark', 'light', ['#8c3a35', '#ffffff', '#aaaacc']],
  ['auto', 'dark', ['#8c3a35', '#ffffff', '#aaaacc']],
]) {
  test(`${theme} figures on a ${system} page use the prepared fill, name and outline`, async (t) => {
    const page = await show(t, '<style>' + css + '</style>' + figure(prepared(), { theme }), system)
    const colors = await inks(page, own + ', ' + pay + ' text')
    const strokes = await page.locator(pay + ' [stroke]').evaluateAll((els) =>
      els.map((e) => getComputedStyle(e).stroke))
    assert.deepEqual([...colors, ...strokes.map(toHex)], expected)
  })
}

test('an auto page still prints the light color after the host removes inline styles', async (t) => {
  const page = await show(t, figure(prepared()).replaceAll(/ style="[^"]*"/g, ''), 'dark')
  assert.deepEqual(await fills(page, own), ['#f4a6a0'])
})

test('forced colors keep a visible name, outline and link on system paper', async (t) => {
  const s = prepared()
  s.edges[0].paint = { line: { light: '#775588', dark: '#aa88cc' } }
  const page = await show(t, '<style>' + css + '</style>' + figure(s))
  const marks = () => page.evaluate(() => {
    const style = (selector) => getComputedStyle(document.querySelector('[data-layout="wide"] ' + selector))
    return [
      style('[data-node="pay"] text').fill,
      style('[data-node="pay"] [stroke]').stroke,
      style('[data-route="shop>pay"] path').stroke,
    ]
  })
  assert.deepEqual((await marks()).map(toHex), ['#121816', '#333333', '#775588'])
  await page.emulateMedia({ forcedColors: 'active' })
  const ink = await page.evaluate(() => getComputedStyle(document.body).color)
  assert.deepEqual(await marks(), [ink, ink, ink])
  assert.notDeepEqual(await inks(page, own), [toHex(ink)])
})
