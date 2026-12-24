/** A team's colors hold while a diagram plays, opens a part, comes back and changes theme. */
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test, { after, before } from 'node:test'
import { build } from 'esbuild'
import { chromium } from 'playwright-core'
import { renderFigure } from '@steamfield/relay'
import { prepareDocument } from '@steamfield/relay/publish'
import { renderMarkdown } from '@steamfield/relay/reader'
import { paletteStyle } from '../dist/color/variables.js'
import { document, value } from './fixtures.mjs'
import { dark, light, relays, strange, toHex } from './palettes.mjs'

const sheet = (name) => readFileSync(new URL(import.meta.resolve('@steamfield/relay/' + name + '.css')), 'utf8')
const css = ['figure', 'interactive', 'reader'].map(sheet).join('\n')
let browser, code
before(async () => {
  browser = await chromium.launch()
  const bundle = await build({
    entryPoints: ['dist/explorer/index.js'],
    bundle: true,
    write: false,
    format: 'iife',
    globalName: 'relay',
  })
  code = bundle.outputFiles[0].text
})
after(() => browser?.close())

/** The shop with every figure in the test's colors, on the section too when `section` is set. */
async function shop({ section = true } = {}) {
  const [root] = value(await prepareDocument(document('Examples/shop'), { instanceId: 'shop' })).roots
  const figures = root.views.map(({ scene }, i) =>
    value(renderFigure({ ...scene, palette: strange }, { instanceId: root.id + '-v' + i })),
  )
  const html = root.html.replace(/<figure[\s\S]*?<\/figure>/g, () => figures.shift())
  assert.equal(figures.length, 0)
  return section ? html.replace('<section ', '<section style="' + paletteStyle(strange) + '" ') : html
}

async function open(t, html, { width = 1120, motion = 'reduce' } = {}) {
  const page = await browser.newPage({
    viewport: { width, height: 900 },
    colorScheme: 'dark',
    reducedMotion: motion,
  })
  const errors = []
  page.on('pageerror', (error) => errors.push(error.message))
  t.after(async () => {
    await page.close()
    assert.deepEqual(errors, [])
  })
  // The page has variables of its own under the short names Relay used to read.
  const page_colors = ':root,.relay-figure{--ink:#ff0000!important;--blue:#ff0000!important;--paper:#ff0000!important;--line:#ff0000!important}'
  await page.setContent('<style>' + css + page_colors + '</style><article class="relay-article">' + html + '</article>')
  await page.addScriptTag({ content: code })
  await page.evaluate(() => {
    const mounted = relay.mountExplorer(document.querySelector('section'))
    if (!mounted.ok) throw new Error(JSON.stringify(mounted.diagnostics))
    window.explorer = mounted.value
  })
  return page
}

/** Every solid color a reader sees: the drawing, the marks that move over it, and everything around it. */
const shown = (page) =>
  page.evaluate(() => {
    const found = {}
    for (const el of document.querySelectorAll('section, section *')) {
      if (!el.getClientRects().length) continue
      for (const pseudo of [null, '::before', '::after']) {
        const style = getComputedStyle(el, pseudo)
        if (pseudo && (style.content === 'none' || style.content === 'normal')) continue
        const values = [style.color, style.backgroundColor, style.backgroundImage, style.boxShadow, style.textDecorationColor]
        if (style.borderTopWidth !== '0px') values.push(style.borderTopColor)
        if (style.outlineStyle !== 'none') values.push(style.outlineColor)
        if (el instanceof SVGElement) values.push(style.fill, style.stroke)
        for (const color of values.join(' ').match(/rgba?\([^)]*\)/g) ?? [])
          found[color] ??= el.tagName + '.' + (el.getAttribute('class') ?? '') + (pseudo ?? '')
      }
    }
    return Object.entries(found)
  })
async function onlyTheTeams(page, when) {
  for (const [color, where] of await shown(page)) {
    const hex = toHex(color)
    assert.ok(!relays.has(hex), `${when}: ${where} has Relay’s ${hex}`)
    assert.notEqual(hex, '#ff0000', `${when}: ${where} takes a color from the page’s own variables`)
  }
}
const colorOf = async (page, selector, property) =>
  toHex(await page.locator(selector).first().evaluate((el, name) => getComputedStyle(el)[name], property))

for (const width of [1120, 360])
  test('a playing shop never shows one of Relay’s colors at ' + width, async (t) => {
    const page = await open(t, await shop(), { width })
    await onlyTheTeams(page, 'at rest')
    const steps = await page.evaluate(() => JSON.parse(document.querySelector('[data-relay-scene]').textContent).story.steps)
    for (const { id, start } of steps) {
      await page.evaluate((time) => explorer.player().seek(time), start + 350)
      await onlyTheTeams(page, 'during ' + id)
    }
    await page.locator('section nav').getByRole('button', { name: 'Views' }).click()
    await onlyTheTeams(page, 'with the list of views open')
    const inner = await page.evaluate(() => JSON.parse(document.querySelector('[data-relay-index]').textContent).views[1].path)
    await page.evaluate((path) => explorer.open(path), inner)
    await onlyTheTeams(page, 'inside a part')
    await page.evaluate(() => explorer.open('shop'))
    await onlyTheTeams(page, 'back outside')
  })

test('the moving dot, the current step, the main button and focus use the team’s colors', async (t) => {
  const page = await open(t, await shop(), { motion: 'no-preference' })
  await page.evaluate(() => explorer.player().seek(350))
  assert.equal(await colorOf(page, '[data-packet]', 'fill'), strange.dark.action)
  assert.equal(await colorOf(page, '.relay-play', 'backgroundColor'), strange.dark.ink)
  assert.equal(await colorOf(page, '.relay-play', 'color'), strange.dark.paper)
  await page.locator('.relay-play').first().focus()
  await page.keyboard.press('Shift+Tab')
  await page.keyboard.press('Tab')
  assert.equal(await colorOf(page, '.relay-play', 'outlineColor'), strange.dark.action)
})

test('a change of theme in the middle of a step changes the colors and keeps the step', async (t) => {
  const page = await open(t, await shop(), { motion: 'no-preference' })
  const now = () =>
    page.evaluate(() => {
      const { step, time } = explorer.player().snapshot()
      return [step, time]
    })
  await page.evaluate(() => explorer.player().seek(350))
  const before = await now()
  assert.equal(before[1], 350)
  await page.emulateMedia({ colorScheme: 'light' })
  assert.equal(await colorOf(page, '[data-packet]', 'fill'), strange.light.action)
  assert.equal(await colorOf(page, '.relay-play', 'backgroundColor'), strange.light.ink)
  assert.deepEqual(await now(), before)
})

test('the way back and the list of views sit on the drawing’s paper', async (t) => {
  const page = await open(t, await shop())
  const behind = await page.locator('section nav button').first().evaluate((el) => {
    while (el && /^rgba.*, 0\)$/.test(getComputedStyle(el).backgroundColor)) el = el.parentElement
    return el && getComputedStyle(el).backgroundColor
  })
  assert.equal(behind && toHex(behind), strange.dark.paper)
})

test('the camera takes the figure’s colors when the section has none', async (t) => {
  const page = await open(t, await shop({ section: false }), { motion: 'no-preference' })
  const inner = await page.evaluate(() => JSON.parse(document.querySelector('[data-relay-index]').textContent).views[1].path)
  const store = await page.evaluate((path) => {
    explorer.open(path)
    const camera = document.querySelector('.relay-camera')
    return camera && getComputedStyle(camera).getPropertyValue('--relay-store').trim()
  }, inner)
  assert.equal(store, strange.dark.store)
})

test('an article without a diagram follows the theme', async (t) => {
  for (const [theme, colorScheme, expected] of [['auto', 'dark', dark], ['dark', 'light', dark], ['light', 'dark', light]]) {
    const { html } = value(await renderMarkdown('[Docs](https://example.org/)', { theme }))
    const page = await browser.newPage({ colorScheme })
    t.after(() => page.close())
    await page.setContent('<style>' + css + '</style>' + html)
    assert.equal(await colorOf(page, 'a', 'textDecorationColor'), expected.action, theme)
  }
})

test('Relay’s styles for the player, the explorer and the reader have no color of their own', () => {
  for (const file of ['player/player', 'player/controls', 'explorer/explorer', 'reader/reader']) {
    const source = readFileSync(new URL('../src/' + file + '.css', import.meta.url), 'utf8')
    assert.deepEqual(source.match(/#[0-9a-f]{3,8}\b/gi), null, file)
    // Short names belong to the page. Relay's all start with its own name.
    assert.deepEqual(source.match(/--(?!relay-|progress)[\w-]+/g), null, file)
  }
})

test('the links and notices of an article take a site’s colors', async () => {
  const colors = { light: { action: '#123456' }, dark: { action: '#abcdef' } }
  const { html } = value(await renderMarkdown('[Docs](https://example.org/)', { colors }))
  assert.match(html, /^<article [^>]*style="[^"]*--relay-light-action:#123456;[^"]*--relay-dark-action:#abcdef/)
  assert.doesNotMatch(value(await renderMarkdown('[Docs](https://example.org/)')).html, /style=/)
})

/** The host prepared Orders with a named swatch. Only its resolved colors may reach the player. */
async function paintedShop(t) {
  const [root] = value(await prepareDocument(document('Examples/shop'), { instanceId: 'shop' })).roots
  const scene = structuredClone(root.views[0].scene)
  const swatch = { name: 'priority', range: { start: 52, end: 60, line: 2, column: 40 } }
  scene.styles = {
    parts: new Map([['orders', { swatch }]]),
    groups: new Map(), links: new Map(), grounds: new Map(), legend: [],
  }
  scene.nodes.find((n) => n.id === 'orders').paint = { fill: { light: '#f4a6a0', dark: '#8c3a35' } }
  const html = value(renderFigure(scene, { instanceId: root.views[0].id }))
  return open(t, root.html.replace(/<figure[\s\S]*?<\/figure>/, () => html))
}

const select = async (page, step) => value(await page.evaluate((id) => explorer.player().select(id), step))
const orders = 'figure:visible [data-node="orders"]'
const orderColors = (page) => page.locator(orders + ' .shell [fill]:not([fill="none"])')
  .evaluateAll((els) => els.map((el) => getComputedStyle(el).fill)).then((colors) => colors.map(toHex))

test('Orders sheds its own color while waiting and gets it back after the retry', async (t) => {
  const page = await paintedShop(t)
  await select(page, 'charge')
  assert.deepEqual(await orderColors(page), ['#8c3a35', '#1b2824'])
  await select(page, 'pending')
  assert.equal(await colorOf(page, orders + ' .face', 'fill'), '#f4b740')
  assert.equal(await page.locator(orders + ' [data-fill="own"]').count(), 0)
  await select(page, 'paid')
  assert.deepEqual(await orderColors(page), ['#8c3a35', '#1b2824'])
})

test('changing theme recolors the author’s edge without leaving the selected step', async (t) => {
  const page = await paintedShop(t)
  await select(page, 'paid')
  const now = () => page.evaluate(() => explorer.player().snapshot())
  const before = await now()
  assert.equal(before.step, 'paid')
  assert.deepEqual(await orderColors(page), ['#8c3a35', '#1b2824'])
  await page.emulateMedia({ colorScheme: 'light' })
  assert.deepEqual(await orderColors(page), ['#f4a6a0', '#ffffff'])
  assert.deepEqual(await now(), before)
})
