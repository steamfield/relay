/** Picture colors at export time, including what changes when a team repaints an author's sheet. */
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { after, before, test } from 'node:test'
import { renderFigure, renderSvg } from '@steamfield/relay/render'
import { renderSheet } from '@steamfield/relay/author'
import { chromium } from 'playwright-core'
import { value } from './fixtures.mjs'
import { dark, light, ratio, relays, strange, toHex } from './palettes.mjs'
import { paintedPieScene, pieScene } from './pictures-fixtures.mjs'

// The four slices in the stand-in drawings don't exercise the other eight fills or any line roles.
const { picturePaint } = await import('../dist/picture/paint.js')
const palette = { light, dark }
const css = readFileSync(new URL(import.meta.resolve('@steamfield/relay/figure.css')), 'utf8')
let browser
before(async () => (browser = await chromium.launch()))
after(() => browser?.close())

function colorOf(colors, role, mode) {
  const color = colors.get(role)
  assert.ok(color, role)
  return typeof color === 'string' ? palette[mode][color] : color[mode]
}

const roles = [
  ['fill', 'light', '8b9dff 8fdfe6 ffb0d5 c9e08f e4ece8 f4a6a0 c5ceff c7eff3 ffd8ea e4f0c7 f2f6f4 fad3d0'],
  ['fill', 'dark', '4d59b8 1d6b74 8c3768 4c6420 53655e 8c3a35 313a69 194347 502941 30401d 34403c 502b27'],
  ['line', 'light', '36443e 2254b5 a62a70 2f7f86 687f2e ab5d57 36443e 2254b5'],
  ['line', 'dark', 'a9bbb2 95baff ff9ccb 3f8d96 728a46 be6c67 a9bbb2 95baff'],
]
for (const [role, mode, expected] of roles) {
  test(`the ${mode} ${role} colors match the chart palette in order`, () => {
    const { colors } = picturePaint(pieScene.picture, palette)
    for (const [i, hex] of expected.split(' ').entries()) {
      const name = role + (i + 1)
      assert.equal(colorOf(colors, name, mode), '#' + hex, name)
    }
  })
}

test('the ground of a section is mostly paper, and its name can be read on it', () => {
  const range = { start: 0, end: 7, line: 1, column: 1, endColumn: 8 }
  const own = ['#1f4e79', '#7a1f3d', '#ffee88', '#000000', '#ffffff'].map((color, i) =>
    ({ name: 'pie' + (i + 1), color, use: 'area', range }))
  const { colors } = picturePaint({ ...pieScene.picture, own }, palette)
  const relayGrounds = Array.from({ length: 12 }, (_, i) => 'ground' + (i + 1))
  for (const mode of ['light', 'dark']) {
    for (const role of [...relayGrounds, ...own.keys().map(i => 'ground-own' + i)])
      assert.ok(ratio(palette[mode].heading, colorOf(colors, role, mode)) >= 4.5, role + ' ' + mode)
  }
  // One part in four of #c9e08f in white.
  assert.equal(colorOf(colors, 'ground4', 'light'), '#f2f7e3')
})

function sheet(scene, colors, theme = 'light') {
  const range = { start: 0, end: 7, line: 1, column: 1, endColumn: 8 }
  const view = { id: 'calls', scene, range, fence: range, fit: { kind: 'fits' }, notes: [] }
  return value(renderSheet([{ id: 'root', path: 'calls', html: '', views: [view] }], { colors, theme }))
}

// A prepared palette carries every token. A host can set just these ten, and Relay derives the rest.
const overrides = ({ paper, ink, line, action, store, later, gateway, waiting, done, failed }) =>
  ({ paper, ink, line, action, store, later, gateway, waiting, done, failed })
const host = { light: overrides(strange.light), dark: overrides(strange.dark) }
const prepared = { ...pieScene, palette: strange }
const defaults = new Set([...relays, ...roles.flatMap(([, , row]) => row.split(' ').map(hex => '#' + hex))])
for (const color of ['#c9e08f', '#4c6420', '#f4a6a0', '#8c3a35']) defaults.delete(color)

for (const [name, draw] of [
  ['renderSvg', theme => value(renderSvg(prepared, { theme }))],
  ['renderFigure', theme => '<style>' + css + '</style>' +
    value(renderFigure(prepared, { instanceId: 'calls', theme }))],
  ['renderSheet', theme => sheet(pieScene, host, theme).pictures[0].html],
]) {
  test(name + ' uses the team’s colors for the slices, key, labels and outlines', async (t) => {
    const page = await browser.newPage({ javaScriptEnabled: false })
    t.after(() => page.close())
    for (const mode of ['light', 'dark']) {
      await page.setContent(draw(mode))
      const drawing = page.locator('svg[data-layout="wide"]')
      const paints = await drawing.locator('rect, path, circle, text').evaluateAll(elements =>
        elements.flatMap(element => {
          const style = getComputedStyle(element)
          return [style.fill, style.stroke]
        }))
      const colors = paints.map(toHex).filter(Boolean)
      assert.equal(await drawing.locator('[data-node="picture"] path[stroke]').count(), 4)
      assert.ok(colors.includes(strange[mode].paper))
      assert.ok(colors.includes(strange[mode].ink))
      assert.deepEqual(colors.filter(color => defaults.has(color)), [], mode)
    }
  })
}

function authored(fill, legend) {
  const scene = structuredClone(paintedPieScene)
  const { own } = scene.picture
  own[0].color = fill
  // A stroke that already reads in both modes leaves just the warnings under test.
  own[1].color = '#777777'
  if (legend) {
    own.push({
      name: 'pieLegendTextColor', color: legend, use: 'text', on: 'paper',
      range: { start: 16, end: 23, line: 1, column: 17, endColumn: 24 },
    })
    for (const { picture } of Object.values(scene.layouts))
      picture.svg = picture.svg.replaceAll('@heading', '@own2')
  }
  return scene
}

function warningsFor(scene, expected) {
  const { warnings } = sheet(scene, {})
  assert.equal(warnings.length, expected.length)
  for (const [index, mode] of expected) {
    const { range, color } = scene.picture.own[index]
    const note = warnings.find(w => w.range?.start === range.start && w.message.includes(mode))
    assert.ok(note, JSON.stringify(warnings))
    assert.deepEqual([note.code, note.severity, note.range], ['W_CONTRAST', 'warning', range])
    assert.ok(note.message.toLowerCase().includes(color))
    assert.match(note.repair, /4\.5:1/)
  }
}

test('the navy slice changes only in light mode, once for both drawings', () => {
  const scene = authored('#0f3d5c')
  const { colors } = picturePaint(scene.picture, palette)
  assert.ok(ratio(colorOf(colors, 'own0', 'light'), '#121816') >= 4.5)
  assert.equal(colorOf(colors, 'own0', 'dark'), '#0f3d5c')
  warningsFor(scene, [[0, 'light']])
})

test('white legend text changes on white paper and stays white on dark paper', () => {
  const scene = authored('#0f3d5c', '#ffffff')
  const { colors } = picturePaint(scene.picture, palette)
  assert.ok(ratio(colorOf(colors, 'own2', 'light'), '#ffffff') >= 4.5)
  assert.equal(colorOf(colors, 'own2', 'dark'), '#ffffff')
  warningsFor(scene, [[0, 'light'], [2, 'light']])
})

test('a sheet warns for each mode when the same slice is unreadable in both', () => {
  warningsFor(authored('#777777'), [[0, 'light'], [0, 'dark']])
})
