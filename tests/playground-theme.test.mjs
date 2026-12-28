/** Picks themes in Playground, and in the page `relay preview` opens, as a person does. */
import { after, before, test } from 'node:test'
import assert from 'node:assert/strict'
import { readdir, readFile } from 'node:fs/promises'
import { chromium } from 'playwright-core'
import { themes as known } from '../dist/theme/themes.js'
import { webServer } from '../scripts/web/server.mjs'

const server = webServer()
let browser, url
before(async () => {
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve))
  url = 'http://127.0.0.1:' + server.address().port + '/relay/'
  browser = await chromium.launch()
})
after(async () => {
  await browser?.close()
  server.close()
})

const storageKey = 'relay.playground.theme'

/** Opens Playground with the Colors panel showing. `setup` runs before the page has loaded. */
async function playground(t, setup = () => {}) {
  const page = await browser.newPage({
    viewport: { width: 1280, height: 820 },
    permissions: ['clipboard-read', 'clipboard-write'],
  })
  const errors = []
  const fonts = []
  page.on('pageerror', (error) => errors.push(error.message))
  page.on('request', (request) => request.resourceType() === 'font' && fonts.push(request.url()))
  t.after(async () => {
    await page.close()
    assert.deepEqual(errors, [])
  })
  page.setDefaultTimeout(7500)
  await setup(page)
  await page.goto(url)
  return { page, fonts, ...(await panel(page)) }
}

/** What a person reads and presses in the panel, and the drawing beside it. */
async function panel(page) {
  const press = (name) => page.getByRole('button', { name, exact: true }).click()
  const drawing = page.locator('.pg-article figure:visible').first()
  await drawing.waitFor()
  await press('Colors')
  const copied = async (name) => {
    await page.evaluate(() => navigator.clipboard.writeText(''))
    await press(name)
    await page.waitForFunction(() => navigator.clipboard.readText())
    return page.evaluate(() => navigator.clipboard.readText())
  }
  return {
    press, drawing, copied,
    themes: page.getByRole('combobox', { name: 'Theme' }),
    color: (name) => page.getByRole('textbox', { name, exact: true }),
    notice: page.locator('.pg-palette > p').last(),
    /** Waits for a drawing in this print. Relay's own look has none to name. */
    drawn: (print) => page
      .locator('.pg-article figure:visible' + (print ? `[data-print=${print}]` : ':not([data-print])')).first().waitFor(),
    async downloaded() {
      const [file] = await Promise.all([page.waitForEvent('download'), press('Download SVG')])
      return readFile(await file.path(), 'utf8')
    },
  }
}

test('a picked theme is drawn and is still there after a reload', async (t) => {
  const { page, themes, drawn } = await playground(t)
  assert.deepEqual(await themes.locator('option').allTextContents(),
    ['Switchboard', 'Press', 'Blueprint', 'Transit', 'Blocks'])
  assert.equal(await themes.inputValue(), 'switchboard')
  await drawn()
  await themes.selectOption('Transit')
  await drawn('outline')
  await page.reload()
  const again = await panel(page)
  await again.drawn('outline')
  assert.equal(await again.themes.inputValue(), 'transit')
  await again.themes.selectOption('Switchboard')
  await again.drawn()
})

test('the copied options and the SVG have the theme, and a shared link doesn’t', async (t) => {
  const { themes, color, drawn, press, copied, downloaded } = await playground(t)
  const sharedLink = async () => {
    await press('Source')
    const link = await copied('Copy link')
    await press('Colors')
    return link
  }
  const link = await sharedLink()
  await themes.selectOption('Press')
  await drawn('halftone')
  assert.equal(await copied('Copy as options'), 'theme: "press"')
  assert.match(await downloaded(), /font-family="'Relay Bitter', system-ui, sans-serif"/)
  assert.equal(await sharedLink(), link)
  await color('Text').fill('#202020')
  assert.equal(await copied('Copy as options'),
    'theme: "press",\ncolors: {\n  "light": {\n    "ink": "#202020"\n  }\n}')
})

test('each field shows the color that’s drawn, and a person’s own color wins over the theme’s', async (t) => {
  const { page, themes, color, drawn, press, downloaded } = await playground(t)
  const { light, dark } = known.blueprint.colors
  const warning = page.locator('.pg-palette > p').first()
  await color('Background').fill('#eef0ff')
  assert.equal(await warning.innerText(), 'Relay’s colors are still in use in dark mode.')
  await themes.selectOption('Blueprint')
  await drawn('inline')
  assert.equal(await warning.innerText(), 'The theme’s colors are still in use in dark mode.')
  assert.equal(await color('Background').inputValue(), '#eef0ff')
  assert.equal(await color('Text').inputValue(), light.ink)
  assert.equal(await color('Done').inputValue(), '#12694f')
  assert.equal(await page.getByLabel('Pick Text', { exact: true }).inputValue(), light.ink)
  const svg = await downloaded()
  assert.match(svg, /fill="#eef0ff" data-fill="paper"/)
  assert.match(svg, new RegExp(`fill="${light.ink}" data-fill="ink"`))
  // A color that can't be used changes neither the drawing nor the theme.
  await color('Text').fill('#12')
  assert.equal(await color('Text').getAttribute('aria-invalid'), 'true')
  assert.match(await downloaded(), new RegExp(`fill="${light.ink}" data-fill="ink"`))
  await press('The theme’s colors')
  assert.equal(await color('Background').inputValue(), '#ffffff')
  await press('Dark')
  await page.locator('.pg-article figure[data-mode=dark][data-print=inline]:visible').first().waitFor()
  assert.equal(await color('Background').inputValue(), dark.paper)
})

test('a saved name that no longer exists gives Relay’s own look', async (t) => {
  const { themes, drawn, notice } = await playground(t, (page) =>
    page.addInitScript((key) => localStorage.setItem(key, 'constructor'), storageKey))
  await drawn()
  assert.equal(await themes.inputValue(), 'switchboard')
  assert.equal(await notice.innerText(), 'The saved theme no longer exists. Pick another one.')
})

test('with storage switched off a theme can still be picked, and the panel says it won’t be kept', async (t) => {
  const { themes, drawn, notice } = await playground(t, (page) =>
    page.addInitScript(() => Object.defineProperty(window, 'localStorage', {
      get() { throw new DOMException('Denied', 'SecurityError') },
    })))
  assert.match(await notice.innerText(), /^Storage is off\./)
  await themes.selectOption('Blocks')
  await drawn('side')
  assert.equal(await notice.innerText(), 'The theme could not be saved. Copy it before you leave.')
})

const fontLoaded = (page, family) => page.waitForFunction((family) =>
  [...document.fonts].some((face) => face.family.includes(family) && face.status === 'loaded'), family)

for (const [label, file, family] of [['Press', 'bitter', 'Relay Bitter'], ['Blocks', 'rubik', 'Relay Rubik']])
  test('only ' + label + ' loads its font, from the page’s own origin', async (t) => {
    const { page, themes, fonts, drawn } = await playground(t)
    await themes.selectOption('Transit')
    await drawn('outline')
    assert.deepEqual(fonts, [])
    await themes.selectOption(label)
    await fontLoaded(page, family)
    assert.deepEqual(fonts, [new URL(file + '.woff2', url).href])
  })

/** Opens the page of `relay preview`, as the command serves it for one file. */
async function commandPage(t, theme, saved) {
  const page = await browser.newPage({ viewport: { width: 1280, height: 820 } })
  if (saved) await page.addInitScript(([key, name]) => localStorage.setItem(key, name), [storageKey, saved])
  t.after(() => page.close())
  page.setDefaultTimeout(7500)
  const files = await readdir('dist/preview')
  const types = { js: 'text/javascript', css: 'text/css', html: 'text/html', woff2: 'font/woff2' }
  const file = { id: 'a', name: 'pay.md', revision: 'one', markdown: '```mermaid\nflowchart LR\n  a[Cart] --> b[Pay]\n```\n' }
  await page.route('http://preview.test/**', async (route) => {
    const path = new URL(route.request().url()).pathname
    if (path === '/api/files') return route.fulfill({ json: { files: [file] } })
    if (path === '/api/files/a') return route.fulfill({ json: file })
    if (path.startsWith('/api/')) return
    const name = path.slice(1) || 'index.html'
    if (!files.includes(name)) return route.fulfill({ status: 404 })
    const body = await readFile('dist/preview/' + name)
    const html = name === 'index.html' && body.toString().replace('<html', `<html data-theme="${theme}"`)
    return route.fulfill({ contentType: types[name.split('.').at(-1)], body: html || body })
  })
  await page.goto('http://preview.test/#preview/local')
  return { page, ...(await panel(page)) }
}

test('relay preview opens in the theme it was given, and another one can be picked', async (t) => {
  const { page, themes, drawn } = await commandPage(t, 'press')
  await drawn('halftone')
  assert.equal(await themes.inputValue(), 'press')
  await themes.selectOption('Blueprint')
  await drawn('inline')
})

test('relay preview draws in Relay’s own look when asked, whatever was picked there last', async (t) => {
  const { themes, drawn } = await commandPage(t, 'switchboard', 'blocks')
  await drawn()
  assert.equal(await themes.inputValue(), 'switchboard')
})

test('relay preview loads the font of the theme it was given', async (t) => {
  const { page } = await commandPage(t, 'press')
  await fontLoaded(page, 'Relay Bitter')
})
