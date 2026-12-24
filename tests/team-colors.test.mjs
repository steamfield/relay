/** One `colors` option, whichever way a diagram reaches a page. */
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { test } from 'node:test'
import { build } from 'esbuild'
import { chromium } from 'playwright-core'
import remarkParse from 'remark-parse'
import remarkRehype from 'remark-rehype'
import rehypeStringify from 'rehype-stringify'
import { unified } from 'unified'
import { compile, renderFigure, renderSvg } from '@steamfield/relay'
import { renderSheet } from '@steamfield/relay/author'
import { decodeIndex, decodeScene } from '@steamfield/relay/payload'
import { prepareDocument, remarkRelay } from '@steamfield/relay/publish'
import { renderMarkdown } from '@steamfield/relay/reader'
import { cases, document, value } from './fixtures.mjs'
import { dark, light, relays } from './palettes.mjs'

const colors = {
  light: { paper: '#fffaf2', ink: '#2b1b3d', line: '#5a4a6e', action: '#7a3cff', store: '#ffd6a5', later: '#b8e8c8', gateway: '#ffc2d1', waiting: '#ffe45c', done: '#1d6b3a', failed: '#a3123a' },
  dark: { paper: '#1b1524', ink: '#f6effc', line: '#b7a6cf', action: '#b79aff', store: '#7a4a1a', later: '#1f5a3a', gateway: '#7a2440', waiting: '#ffe45c', done: '#7fe0a0', failed: '#ff9ab0' },
}
const shop = document('Examples/shop')
const markdown = '# One\n\n```mermaid\n' + cases.checkout.trim() + '\n```\n\n' + shop
const own = (html) => [...html.matchAll(/(?:fill|stroke)="(#[0-9a-f]{6})"/g)].map(([, hex]) => hex).filter((hex) => relays.has(hex))
const scenes = (html) => [...html.matchAll(/data-relay-scene>([^<]+)/g)].map(([, text]) => value(decodeScene(text)))

const hosts = {
  'prepareDocument': async (options) => value(await prepareDocument(markdown, options)).roots.map(({ html }) => html).join(''),
  'the reader': async (options) => value(await renderMarkdown(markdown, options)).html,
  'the remark plugin': async (options) =>
    String(
      await unified()
        .use(remarkParse)
        .use(remarkRelay, options)
        .use(remarkRehype, { allowDangerousHtml: true })
        .use(rehypeStringify)
        .process(markdown),
    ),
}
for (const [name, publish] of Object.entries(hosts))
  test(name + ' draws in a team’s colors and leaves none of Relay’s', async () => {
    const plain = await publish({ instanceId: 'doc' })
    const html = await publish({ instanceId: 'doc', colors })
    assert.ok(own(plain).length > 20)
    assert.deepEqual(own(html), [])
    assert.match(html, /--relay-light-store: ?#ffd6a5/)
    assert.match(html, /--relay-dark-store: ?#7a4a1a/)
  })

test('connected diagrams carry the palette once, and a diagram on its own carries it in its scene', async () => {
  const { roots } = value(await prepareDocument(markdown, { instanceId: 'doc', colors }))
  const [alone, connected] = roots.map(({ html }) => html)
  assert.equal(scenes(alone)[0].palette.light.store, '#ffd6a5')
  const index = value(decodeIndex(connected.match(/data-relay-index>([^<]+)/)[1]))
  assert.equal(index.palette.dark.store, '#7a4a1a')
  assert.ok(scenes(connected).length > 0)
  for (const scene of scenes(connected)) assert.equal(scene.palette, undefined)
  assert.equal(connected.match(/--relay-light-store:/g).length, 1)
})

test('a document without colors publishes no palette', async () => {
  for (const { html } of value(await prepareDocument(markdown, { instanceId: 'doc' })).roots)
    assert.doesNotMatch(html, /palette|--relay-/)
})

test('a drawing, a figure and the author’s sheet take the same option', async () => {
  const scene = value(await compile(cases.checkout))
  for (const theme of ['light', 'dark']) {
    const svg = value(renderSvg(scene, { theme, colors }))
    assert.deepEqual(own(svg), [])
    assert.ok(svg.includes(colors[theme].paper))
  }
  assert.deepEqual(own(value(renderFigure(scene, { instanceId: 'x', colors }))), [])
  const { roots } = value(await prepareDocument(shop))
  const { html, pictures } = value(renderSheet(roots, { theme: 'dark', colors }))
  for (const page of [html, ...pictures.map((picture) => picture.html)]) {
    assert.deepEqual(own(page), [])
    assert.ok(!page.includes(dark.paper), 'the page around the drawing is still Relay’s')
  }
})

test('a sheet of documents already in a team’s colors puts them on that team’s page', async () => {
  const { roots } = value(await prepareDocument(shop, { colors }))
  const { html } = value(renderSheet(roots, { theme: 'dark' }))
  assert.ok(html.includes('background:' + colors.dark.paper))
  assert.ok(!html.includes(dark.paper))
})

test('a pair that is hard to read is reported once, and the build goes on', async () => {
  const weak = { light: { action: '#ffe680' }, dark: { action: '#ffe680' } }
  const { roots, diagnostics } = value(await prepareDocument(markdown, { colors: weak, strict: true }))
  assert.equal(roots.length, 2)
  assert.deepEqual(diagnostics.filter(({ code }) => code === 'W_CONTRAST').length, 1)
  const [{ severity, message, range }] = diagnostics
  assert.deepEqual([severity, range], ['warning', undefined])
  assert.match(message, /#ffe680/)
  const half = value(await prepareDocument(markdown, { colors: { light: { store: '#ffd6a5' } } }))
  assert.deepEqual(half.diagnostics.map(({ code }) => code), ['W_COLORS'])
})

test('a color Relay can’t use is refused by name, and by every host', async () => {
  const bad = { light: { store: 'url(#x)' } }
  const scene = value(await compile(cases.checkout))
  for (const refused of [
    await prepareDocument(markdown, { colors: bad }),
    await renderMarkdown(markdown, { colors: bad }),
    renderSvg(scene, { colors: bad }),
    renderFigure(scene, { instanceId: 'x', colors: bad }),
    renderSheet([], { colors: bad }),
  ]) {
    assert.deepEqual([refused.ok, refused.diagnostics?.[0].code], [false, 'E_INPUT'])
    assert.match(refused.diagnostics[0].message, /store/)
  }
  await assert.rejects(hosts['the remark plugin']({ colors: bad }), ({ ruleId, reason }) => ruleId === 'E_INPUT' && /store/.test(reason))
  for (const colors of [null, [], 'red', { light: null }, { sepia: {} }])
    assert.equal((await prepareDocument(markdown, { colors })).ok, false, JSON.stringify(colors))
})

test('`plain` decides whether an unmarked flowchart is drawn, and the old name says so', async () => {
  const unmarked = '```mermaid\nflowchart LR\na --> b\n```\n'
  assert.equal(value(await prepareDocument(unmarked)).roots.length, 0)
  assert.equal(value(await prepareDocument(unmarked, { plain: true })).roots.length, 1)
  const old = await prepareDocument(unmarked, { ['plain' + 'Flowcharts']: true })
  assert.equal(old.ok, false)
  assert.match(old.diagnostics[0].repair, /\bplain\b/)
  await assert.rejects(hosts['the remark plugin']({ ['plain' + 'Flowcharts']: true }), /\bplain\b/)
})

test('VS Code offers the ten roles for light and dark', () => {
  const { contributes } = JSON.parse(readFileSync('apps/vscode/package.json', 'utf8'))
  const setting = contributes.configuration.properties['relay.colors']
  for (const mode of ['light', 'dark'])
    assert.deepEqual(Object.keys(setting.properties[mode].properties).sort(), Object.keys(colors[mode]).sort())
  assert.ok(Object.keys(light).includes('store'))
})

const shade = { light: '#f4a6a0', dark: '#8c3a35' }
const swatchOptions = (swatches) => ({ colors: { swatches } })

function refusedSwatch(result, location) {
  assert.equal(result.ok, false)
  assert.equal(result.diagnostics.length, 1)
  const [error] = result.diagnostics
  assert.deepEqual([error.code, error.severity, error.location], ['E_INPUT', 'error', location])
  assert.ok(error.message && error.repair)
}

test('a team can offer 24 swatches in addition to Relay’s own', async () => {
  const swatches = Object.fromEntries(Array.from({ length: 24 }, (_, i) => ['color' + i, shade]))
  const { roots, diagnostics } = value(await prepareDocument(
    '~~~mermaid\nflowchart LR\na --> b\n%%@relay 1\n~~~', swatchOptions(swatches),
  ))
  assert.equal(roots.length, 1)
  assert.deepEqual(diagnostics, [])
})

test('a 25th swatch exceeds the team limit', async () => {
  const swatches = Object.fromEntries(Array.from({ length: 25 }, (_, i) => ['color' + i, shade]))
  const result = await prepareDocument('', swatchOptions(swatches))
  refusedSwatch(result, 'colors.swatches')
  assert.match(result.diagnostics[0].message + result.diagnostics[0].repair, /\b24\b/)
})

for (const [what, swatches, field] of [
  ['a reserved name', { ['__proto__']: shade }, '__proto__'],
  ['a missing light color', { broken: { dark: '#123' } }, 'broken.light'],
  ['a missing dark color', { broken: { light: '#fff' } }, 'broken.dark'],
  ['a third mode', { broken: { ...shade, sepia: '#ccc' } }, 'broken.sepia'],
  ['a URL', { broken: { ...shade, light: 'url(#x)' } }, 'broken.light'],
  ['a gradient', { broken: { ...shade, dark: 'linear-gradient(red,blue)' } }, 'broken.dark'],
  ['a non-string color', { broken: { ...shade, light: 5 } }, 'broken.light'],
]) {
  test('a swatch with ' + what + ' is refused at its field', async () => {
    refusedSwatch(await prepareDocument('', swatchOptions(swatches)), 'colors.swatches.' + field)
  })
}

for (const field of ['broken', 'broken.dark']) {
  test('checking swatches never reads a getter at ' + field, async () => {
    let reads = 0
    const swatches = { broken: { ...shade } }
    const nested = field === 'broken.dark'
    Object.defineProperty(nested ? swatches.broken : swatches, nested ? 'dark' : 'broken', {
      enumerable: true,
      get() {
        reads++
        return nested ? '#333' : shade
      },
    })
    const result = await prepareDocument('', swatchOptions(swatches))
    assert.equal(reads, 0)
    refusedSwatch(result, 'colors.swatches.' + field)
  })
}

const invalidSwatch = swatchOptions({ broken: { light: '#fff', dark: 'var(--brand)' } })

for (const [name, draw] of [
  ['renderSvg', (scene, options) => renderSvg(scene, options)],
  ['renderFigure', (scene, options) => renderFigure(scene, { instanceId: 'pay', ...options })],
]) {
  test(name + ' accepts team swatches and locates a bad color even on an unstyled diagram', async () => {
    const scene = value(await compile('flowchart LR\na --> b'))
    refusedSwatch(draw(scene, invalidSwatch), 'colors.swatches.broken.dark')
    assert.ok(value(draw(scene, swatchOptions({ broken: shade }))))
  })
}

test('the sheet and Markdown reader report the same swatch location as publication', async () => {
  for (const result of [
    await prepareDocument('', invalidSwatch),
    await renderMarkdown('', invalidSwatch),
    renderSheet([], invalidSwatch),
  ])
    refusedSwatch(result, 'colors.swatches.broken.dark')
})

test('remark names the swatch and mode when a stylesheet variable is refused', async () => {
  await assert.rejects(hosts['the remark plugin'](invalidSwatch), ({ ruleId, reason }) =>
    ruleId === 'E_INPUT' && /broken/.test(reason) && /dark/.test(reason))
})

/** Read the checked options as they arrive at the worker supplied by a reader host. */
async function readerPage(t) {
  const bundle = await build({
    stdin: { contents: "export { mountReader } from '@steamfield/relay/reader'", resolveDir: process.cwd() },
    bundle: true, format: 'iife', globalName: 'Relay', write: false,
  })
  const browser = await chromium.launch()
  t.after(() => browser.close())
  const page = await browser.newPage()
  await page.addScriptTag({ content: bundle.outputFiles[0].text })
  return page
}

test('mountReader rejects a bad swatch before it starts a reader', async (t) => {
  const page = await readerPage(t)
  const result = await page.evaluate((options) => {
    const mounted = Relay.mountReader(document.createElement('main'), options)
    if (!mounted.ok) return mounted
    mounted.value.destroy()
    return { ok: true }
  }, invalidSwatch)
  refusedSwatch(result, 'colors.swatches.broken.dark')
})

test('the reader worker gets the team’s checked colors over Relay’s red and green', async (t) => {
  const page = await readerPage(t)
  const checked = await page.evaluate(async () => {
    const script = 'onmessage = ({data}) => postMessage(data.options.swatches)'
    const url = URL.createObjectURL(new Blob([script], { type: 'text/javascript' }))
    async function read(swatches) {
      const worker = new Worker(url)
      const received = new Promise((resolve, reject) => {
        worker.addEventListener('message', ({ data }) => resolve(data), { once: true })
        worker.addEventListener('error', reject, { once: true })
      })
      const result = Relay.mountReader(document.createElement('main'), {
        colors: { swatches }, worker: () => worker,
      })
      try {
        if (!result.ok) throw new Error(JSON.stringify(result.diagnostics))
        const pending = result.value.update('Read me')
        const options = await Promise.race([received, pending])
        result.value.cancelPending()
        await pending
        return options
      } finally {
        result.value?.destroy()
        worker.terminate()
      }
    }
    try {
      return [
        await read({}),
        await read({ red: { light: '#abc', dark: 'navy' }, broken: { light: 'red', dark: '#000' } }),
      ]
    } finally {
      URL.revokeObjectURL(url)
    }
  })
  assert.deepEqual(checked, [
    {
      red: { light: '#f4a6a0', dark: '#f4a6a0' },
      green: { light: '#c9e08f', dark: '#c9e08f' },
    },
    {
      red: { light: '#aabbcc', dark: '#000080' },
      green: { light: '#c9e08f', dark: '#c9e08f' },
      broken: { light: '#ff0000', dark: '#000000' },
    },
  ])
})
