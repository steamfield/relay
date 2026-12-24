/** Every colored thing in a drawing says which color it has, so a page can follow the theme and the team. */
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test, { after, before } from 'node:test'
import { chromium } from 'playwright-core'
import { compile, renderFigure, renderSvg } from '@steamfield/relay'
import { decodeScene, encodeScene } from '@steamfield/relay/payload'
import { finish } from '../dist/color/roles.js'
import { contrast } from '../dist/color/value.js'
import { cases, value } from './fixtures.mjs'
import { dark, light, strange, toHex } from './palettes.mjs'

const css = readFileSync(new URL(import.meta.resolve('@steamfield/relay/figure.css')), 'utf8')
let browser
before(async () => (browser = await chromium.launch()))
after(() => browser?.close())

/** Each color in the markup, with the token its element names. */
function painted(svg) {
  return [...svg.matchAll(/<\w+\b[^>]*>/g)].flatMap(([tag]) =>
    [...tag.matchAll(/ (fill|stroke)="(?!none)([^"]*)"/g)].map(([, property, color]) => ({
      tag,
      color,
      token: tag.match(new RegExp(` data-${property}="(\\w+)"`))?.[1],
    })),
  )
}
const scenes = {}
before(async () => {
  for (const [name, source] of Object.entries(cases)) scenes[name] = value(await compile(source))
  // An outside board, a held lock, someone else's system and a part waiting inside it.
  scenes.mixed = value(
    await compile(
      'flowchart LR\na[Desk] --> b[Queue]\nb --> c[Bank]\na --> d{Open?}\nd ==> c\n%%@relay 1\n%%@kind b queue\n%%@kind c external\n%%@rows a b\n%%@step one "Wait"\n%%@send b -> c "Ask" attention\n%%@state c waiting "Busy"\n%%@owner b c\n%%@step two "Stop"\n%%@send b -> c "Ask" blocked\n%%@state c failed "Down"\n%%@state b done "Saved"',
    ),
  )
})

for (const mode of ['light', 'dark'])
  test('every color in a ' + mode + ' drawing is the token its shape names', () => {
    for (const [name, scene] of Object.entries(scenes))
      for (const palette of [undefined, strange]) {
        const steps = scene.story ? scene.story.steps.map((step) => step.id) : [undefined]
        for (const step of steps)
          for (const layout of ['wide', 'compact']) {
            const svg = value(renderSvg({ ...scene, ...(palette && { palette }) }, { theme: mode, layout, ...(step && { step }) }))
            const colors = painted(svg)
            assert.ok(colors.length > 5)
            const expected = (palette ?? { light, dark })[mode]
            for (const { tag, color, token } of colors) assert.equal(color, expected[token], name + ': ' + tag)
          }
      }
  })

test('on an auto page every shape takes the color of its token in the page’s mode', async () => {
  // In light two roles share a color. A stylesheet that goes by value can't tell them apart.
  const shared = { ...strange, light: { ...strange.light, store: strange.light.face, later: strange.light.face } }
  for (const palette of [undefined, shared]) {
    const figures = Object.entries(scenes)
      .map(([name, scene]) => value(renderFigure({ ...scene, ...(palette && { palette }) }, { instanceId: name })))
      .join('')
    for (const mode of ['light', 'dark']) {
      const page = await browser.newPage({ colorScheme: mode })
      await page.setContent('<style>' + css + '</style>' + figures)
      const found = await page.evaluate(() =>
        ['fill', 'stroke'].flatMap((property) =>
          [...document.querySelectorAll('svg [data-' + property + ']')].map((el) => [
            el.getAttribute('data-' + property),
            getComputedStyle(el)[property],
          ]),
        ),
      )
      await page.close()
      assert.ok(found.length > 500)
      const expected = (palette ?? { light, dark })[mode]
      for (const [token, computed] of found) assert.equal(toHex(computed), expected[token], mode + ' ' + token)
    }
  }
})

test('text on a part can be read when a team’s store is dark and its queue is pale, or the other way', async () => {
  const scene = value(await compile('flowchart LR\na[(Orders)] --> b[Email queue]\n%%@relay 1\n%%@kind b queue'))
  for (const [store, later] of [['#102a43', '#ffe08a'], ['#ffe08a', '#102a43']]) {
    const set = { store, later }
    const { palette } = value(finish({ light: set, dark: set }))
    for (const theme of ['light', 'dark']) {
      const svg = value(renderSvg({ ...scene, palette }, { theme, layout: 'wide' }))
      for (const [id, behind] of [['a', store], ['b', later]]) {
        const part = svg.split('data-node="' + id + '"')[1].split('data-node=')[0]
        assert.ok(part.includes(behind), id + ' is printed in ' + behind)
        const color = part.match(/<text [^>]*fill="(#\w+)"/)[1]
        assert.ok(contrast(color, behind) >= 4.5, `${theme}: ${color} on ${behind}`)
      }
    }
  }
})

test('a waiting status board says so in a color that can be read on it', async () => {
  const waiting = '#5c3a00'
  const { palette } = value(finish({ light: { waiting }, dark: { waiting } }))
  const scene = value(await compile('flowchart LR\na[Desk] --> b[Queue]\n%%@relay 1\n%%@rows a b\n%%@step one "Wait"\n%%@send a -> b "Ask"\n%%@state a waiting'))
  const svg = value(renderSvg({ ...scene, palette }, { step: 'one', layout: 'wide' }))
  const board = svg.split('data-node="a"')[1].split('data-node=')[0]
  const color = board.match(/<text [^>]*fill="(#\w+)"[^>]*>Waiting</)[1]
  assert.ok(contrast(color, palette.light.plate) >= 4.5, color)
})

test('a figure with a palette shows it around the drawing too', async () => {
  const page = await browser.newPage({ colorScheme: 'dark' })
  const html = value(renderFigure({ ...scenes.shop, palette: strange }, { instanceId: 'shop' }))
  await page.setContent('<style>' + css + '</style>' + html)
  const [background, color] = await page.evaluate(() => {
    const { backgroundColor, color } = getComputedStyle(document.querySelector('figure'))
    return [backgroundColor, color]
  })
  await page.close()
  assert.deepEqual([toHex(background), toHex(color)], [strange.dark.paper, strange.dark.ink])
})

test('a fixed theme ignores the page’s mode', async () => {
  const page = await browser.newPage({ colorScheme: 'dark' })
  const html = value(renderFigure({ ...scenes.shop, palette: strange }, { instanceId: 'shop', theme: 'light' }))
  await page.setContent('<style>' + css + '</style>' + html)
  const paper = await page.evaluate(() => getComputedStyle(document.querySelector('svg > rect')).fill)
  await page.close()
  assert.equal(toHex(paper), strange.light.paper)
})

test('a palette travels with the page, and a changed one is refused', () => {
  const page = value(encodeScene({ ...scenes.shop, palette: strange }))
  assert.deepEqual(value(decodeScene(page)).palette, strange)
  const refused = (change) => {
    const scene = JSON.parse(page)
    change(scene.palette)
    const { ok, diagnostics } = decodeScene(JSON.stringify(scene))
    return [ok, diagnostics?.[0].code, diagnostics?.[0].location]
  }
  assert.deepEqual(
    [
      refused((palette) => (palette.dark.store = 'url(https://example.com/x)')),
      refused((palette) => (palette.light.ink = 'red;background:blue')),
      refused((palette) => delete palette.light.face),
      refused((palette) => (palette.light.accent = '#ffffff')),
      refused((palette) => delete palette.dark),
    ],
    [
      [false, 'E_PAYLOAD', '$.palette.dark.store'],
      [false, 'E_PAYLOAD', '$.palette.light.ink'],
      [false, 'E_PAYLOAD', '$.palette.light.face'],
      [false, 'E_PAYLOAD', '$.palette.light'],
      [false, 'E_PAYLOAD', '$.palette.dark'],
    ],
  )
})
