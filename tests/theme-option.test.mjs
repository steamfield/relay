/** Site themes across exports, publications and a reader with its own worker. */
import assert from 'node:assert/strict'
import { basename } from 'node:path'
import { after, test } from 'node:test'
import { build } from 'esbuild'
import { chromium } from 'playwright-core'
import stringify from 'rehype-stringify'
import remarkParse from 'remark-parse'
import remarkRehype from 'remark-rehype'
import { unified } from 'unified'
import { renderFigure, renderSvg } from '@steamfield/relay'
import { drawView, renderSheet } from '@steamfield/relay/author'
import { decodeScene } from '@steamfield/relay/payload'
import { prepareDocument, remarkRelay } from '@steamfield/relay/publish'
import { renderMarkdown } from '@steamfield/relay/reader'
import { webServer } from '../scripts/web/server.mjs'
import { document as example, value } from './fixtures.mjs'

const markdown = example('Examples/checkout')
const press = { theme: 'press' }
const standard = { theme: 'switchboard' }
const { roots } = value(await prepareDocument(markdown))
const [shop, payments] = roots[0].views
const remark = (options) =>
  unified().use(remarkParse).use(remarkRelay, options).use(remarkRehype).use(stringify).process(markdown)
const article = async (options) => value(await renderMarkdown(markdown, options)).html
const publication = async (options) => value(await prepareDocument(markdown, options)).roots[0].html

for (const [name, publish] of [
  ['prepareDocument', publication],
  ['renderMarkdown', article],
  ['remarkRelay', async (options) => String(await remark(options))],
]) {
  test(name + ' gives every view the same print and saves it for playback', async () => {
    assert.equal(await publish(standard), await publish({}))
    const html = await publish(press)
    assert.equal(html.match(/data-print="halftone"/g)?.length, 2)
    assert.match(html, /--relay-dark-paper: ?#111111/)
    const scene = value(decodeScene(html.match(/data-relay-scene(?:="")?>([^<]+)/)[1]))
    assert.equal(scene.look.print, 'halftone')
    assert.equal(scene.palette, undefined)
  })
}

test('a sheet and an individual view draw the same Press SVG on the same paper', () => {
  const options = { ...press, mode: 'dark' }
  const svg = value(renderSvg(shop.scene, options))
  assert.match(svg, /Relay Bitter/)
  assert.match(svg, /fill="#111111" data-fill="paper"/)
  const sheet = value(renderSheet(roots, options))
  assert.deepEqual(sheet.warnings, [])
  assert.deepEqual(value(drawView(roots, options)), sheet.pictures[0])
  assert.ok(sheet.pictures[0].html.includes(svg))
  assert.match(sheet.pictures[0].html, /background:#111111/)
  assert.deepEqual(value(renderSheet(roots, standard)), value(renderSheet(roots)))
})

test('a new theme replaces the entire prepared look and palette, including in playback', async () => {
  const prepared = value(await prepareDocument(markdown, { ...press, colors: { light: { paper: 'ivory' } } }))
  const scene = prepared.roots[0].views[1].scene
  const figure = (view, options) => value(renderFigure(view, { instanceId: 'pay', ...options }))
  assert.match(figure(scene), /data-print="halftone".*#fffff0/s)
  assert.equal(figure(scene, standard), figure(payments.scene))
  assert.equal(value(renderSvg(scene, standard)), value(renderSvg(payments.scene)))
  assert.equal(figure(scene, press), figure(payments.scene, press))
  assert.match(figure(payments.scene, press), /data-print="halftone"/)
  assert.deepEqual(value(renderSheet(prepared.roots, standard)), value(renderSheet(roots)))
})

test('site roles override Press independently in each mode and keep the site’s swatches', async () => {
  const colors = {
    light: { line: '#123456' }, dark: { store: '#234567' },
    swatches: { outage: { light: '#ffbbaa', dark: '#803939' } },
  }
  const source = '~~~mermaid\nflowchart LR\na:::outage --> b\n%%@relay 1\n~~~'
  const { diagnostics, roots } = value(await prepareDocument(source, { ...press, colors }))
  assert.deepEqual(diagnostics, [])
  const { palette: { light, dark }, nodes } = roots[0].views[0].scene
  assert.deepEqual([light.line, dark.line, light.store, dark.store], ['#123456', '#b9b9b5', '#58c3d8', '#234567'])
  assert.deepEqual(nodes[0].paint.fill, colors.swatches.outage)
})

test('contrast is checked once against the theme paper', () => {
  const colors = { dark: { line: '#111111' } }
  const { warnings } = value(renderSheet(roots, { ...press, colors }))
  assert.deepEqual(warnings.map(({ code, location }) => [code, location]),
    [['W_CONTRAST', 'colors.dark.line'], ['W_COLORS', 'colors.light']])
  assert.match(warnings[0].message, /#111111 on paper #111111/)
})

test('a site that sets a role in one mode only hears of it with a theme too', () => {
  for (const [colors, missing] of [
    [{ light: { action: '#005a9c' } }, 'dark'], [{ dark: { done: '#8fd18f' } }, 'light'],
  ]) for (const [options, whose] of [[press, 'The theme'], [standard, 'Relay'], [{}, 'Relay']]) {
    const { warnings } = value(renderSheet(roots, { ...options, colors }))
    assert.deepEqual(warnings.map(({ code, location }) => [code, location]), [['W_COLORS', 'colors.' + missing]])
    assert.ok(warnings[0].message.includes(`${whose} uses its own colors in ${missing} mode.`), warnings[0].message)
  }
  assert.deepEqual(value(renderSheet(roots, press)).warnings, [])
})

test('a color a site lets through is mixed with the theme’s paper', async () => {
  const colors = { light: { line: '#333333' }, dark: { line: '#ffffff80' } }
  const { roots } = value(await prepareDocument('~~~mermaid\nflowchart LR\na --> b\n%%@relay 1\n~~~', { ...press, colors }))
  assert.equal(roots[0].views[0].scene.palette.dark.line, '#888888')
})

test('invalid themes name the field and choices, and old mode values give the new spelling', async () => {
  for (const theme of ['neon', '', null, 42, ['press'], '__proto__', 'dark', 'light', 'auto']) {
    const refused = await prepareDocument('', { theme })
    assert.equal(refused.ok, false)
    const [issue] = refused.diagnostics
    assert.deepEqual([issue.code, issue.location], ['E_INPUT', 'theme'])
    assert.match(issue.repair, /switchboard.*press/)
    if (['dark', 'light', 'auto'].includes(theme)) assert.match(issue.repair, /mode/)
  }
  await assert.rejects(remark({ theme: 'neon' }), { ruleId: 'E_INPUT', message: /theme.*switchboard.*press/ })
})

test('theme and role getters are refused at their fields without running them', async () => {
  let reads = 0
  const getter = { enumerable: true, get() { reads++ } }
  const options = Object.defineProperty({}, 'theme', getter)
  for (const refused of [
    renderSvg(shop.scene, options), renderFigure(shop.scene, Object.defineProperty({ instanceId: 'x' }, 'theme', getter)),
    renderSheet(roots, options), drawView(roots, options), await renderMarkdown('', options),
  ]) {
    assert.deepEqual(refused.diagnostics.map(({ code, location }) => [code, location]), [['E_INPUT', 'theme']])
    assert.match(refused.diagnostics[0].repair, /switchboard.*press/)
  }
  const colors = { light: Object.defineProperty({}, 'ink', getter) }
  const refused = renderSheet(roots, { ...press, colors })
  assert.equal(refused.diagnostics[0].location, 'colors.light.ink')
  assert.equal(reads, 0)
})

let browser, files, server
after(async () => {
  await browser?.close()
  server?.close()
})

async function readerPage(t) {
  if (!files) {
    const bundle = await build({
      entryPoints: {
        reader: '@steamfield/relay/reader', bootstrap: '@steamfield/relay/bootstrap',
      },
      bundle: true, write: false, splitting: true, format: 'esm', outdir: 'out', chunkNames: '[name]-[hash]',
    })
    files = new Map(bundle.outputFiles.map((file) => ['/' + basename(file.path), file.text]))
    server = webServer()
    await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve))
    browser = await chromium.launch()
  }
  const page = await browser.newPage({ reducedMotion: 'reduce' })
  t.after(() => page.close())
  page.setDefaultTimeout(7000)
  const url = 'http://127.0.0.1:' + server.address().port
  await page.route(url + '/**', (route) => {
    const path = new URL(route.request().url()).pathname
    if (path === '/') return route.fulfill({ contentType: 'text/html', body: '<main></main>' })
    if (!files.has(path)) return route.continue()
    return route.fulfill({ contentType: 'text/javascript', body: files.get(path) })
  })
  await page.goto(url)
  await page.evaluate(async (source) => {
    const { mountReader } = await import('/reader.js')
    window.mount = (options) => mountReader(document.querySelector('main'), {
      worker: () => new Worker('/worker.js', { type: 'module' }), ...options,
    }).value
    window.draw = async (options) => {
      const result = await reader.update(source, options)
      if (!result.ok) throw Error(JSON.stringify(result.diagnostics))
      return [...document.querySelectorAll('figure')].map((figure) => figure.dataset.print ?? 'default')
    }
  }, markdown)
  return page
}

test('the worker receives the mounted theme and each update returns to it by default', async (t) => {
  const page = await readerPage(t)
  const prints = await page.evaluate(async () => {
    window.reader = mount({ theme: 'press' })
    return [await draw(), await draw({ theme: 'switchboard' }), await draw({ colors: {} })]
  })
  assert.deepEqual(prints, [['halftone', 'halftone'], ['default', 'default'], ['halftone', 'halftone']])
})

test('a change of look alone redraws the open view and keeps its step', async (t) => {
  const page = await readerPage(t)
  const colors = {
    light: { paper: '#ffffff', ink: '#0d0d0d', line: '#3d3d3d', action: '#1b46b8', store: '#58c3d8', later: '#f58ab4', gateway: '#9a9af5' },
    dark: { paper: '#111111', ink: '#f7f7f5', line: '#b9b9b5', action: '#a3bfff', store: '#1c7688', later: '#9c3a66', gateway: '#8b8bf0' },
  }
  await page.evaluate(async (colors) => {
    window.reader = mount({ colors })
    await draw({ path: 'shop.payments' })
  }, colors)
  await page.getByRole('button', { name: 'Answer', exact: true }).click()
  const state = await page.evaluate(async () => {
    const prints = await draw({ theme: 'press' })
    const { path, step } = reader.current()
    return [prints, path, step, await draw()]
  })
  assert.deepEqual(state, [['halftone', 'halftone'], 'shop.payments', 'answer', ['default', 'default']])
})

/** A page with one diagram at its second step, on a phone. The function it returns draws it in another theme. */
async function aloneOnPhone(t) {
  const page = await readerPage(t)
  await page.setViewportSize({ width: 390, height: 800 })
  const parts = Array.from({ length: 8 }, (_, i) => `p${i + 1}[Department ${i + 1}]`).join(' & ')
  const source = '~~~mermaid\nflowchart LR\np0[Front desk] --> ' + parts + '\n%%@relay 1\n%%@step first "First"\n' +
    '%%@send p0 -> p1 "Order"\n%%@step second "Second"\n%%@send p0 -> p2 "Order"\n~~~'
  const change = (theme) => page.evaluate(async ([source, theme]) => {
    window.reader ??= mount()
    const updated = await reader.update(source, { theme })
    if (!updated.ok) throw Error(JSON.stringify(updated.diagnostics))
    const { time, step } = reader.current().player.snapshot()
    return { plays: !!document.querySelector('.relay-stage'), time, step }
  }, [source, theme])
  await change('switchboard')
  await page.getByRole('button', { name: 'Second', exact: true }).click()
  return { page, change }
}

test('a diagram on its own is still at its step after a theme whose print didn’t load', async (t) => {
  const { page, change } = await aloneOnPhone(t)
  const toggle = page.locator('.relay-scope')
  await toggle.click()
  await page.route(/\/prints-\w+\.js$/, (route) => route.abort())
  const { plays, ...place } = await change('press')
  assert.deepEqual([plays, place.step], [false, 'second'])
  assert.deepEqual(await change('switchboard'), { plays: true, ...place })
  assert.equal(await toggle.getAttribute('aria-pressed'), 'true')
})

test('a diagram on its own still shows its whole map on a phone after a change of theme', async (t) => {
  const { page, change } = await aloneOnPhone(t)
  const toggle = page.locator('.relay-scope')
  await toggle.click()
  const { plays, step } = await change('press')
  assert.deepEqual([plays, step, await toggle.getAttribute('aria-pressed')], [true, 'second', 'true'])
})

test('the version before a mistake keeps the theme’s font', async (t) => {
  const page = await readerPage(t)
  await page.setViewportSize({ width: 390, height: 800 })
  const fonts = await page.evaluate(async () => {
    const font = () => getComputedStyle(document.querySelector('main .relay-map')).getPropertyValue('--relay-font')
    window.reader = mount({ theme: 'press' })
    const good = '~~~mermaid\nflowchart LR\na --> b\n%%@relay 1\n~~~'
    await reader.update(good)
    const before = font()
    await reader.update(good.replace('a --> b', 'a --> ['))
    return [before, font(), !!document.querySelector('.relay-stale .relay-map')]
  })
  assert.match(fonts[0], /Relay Bitter/)
  assert.deepEqual(fonts, [fonts[0], fonts[0], true])
})

test('a refused update takes away the outline of the one it replaced', async (t) => {
  const page = await readerPage(t)
  const outcome = await page.evaluate(async (source) => {
    const main = document.querySelector('main')
    window.reader = mount()
    const first = reader.update(source)
    while (!main.querySelector('[data-relay-pending]')) await new Promise((resolve) => setTimeout(resolve, 1))
    const second = await reader.update(source, { theme: 'neon' })
    return [second.diagnostics[0].code, (await first).diagnostics[0].code, main.childElementCount]
  }, markdown)
  assert.deepEqual(outcome, ['E_INPUT', 'E_CANCELLED', 0])
})

for (const action of ['cancelPending', 'destroy', 'update']) {
  test(action + ' settles a superseded update before the print arrives', async (t) => {
    const page = await readerPage(t)
    const held = page.waitForRequest(/\/prints-\w+\.js$/)
    const release = Promise.withResolvers()
    t.after(release.resolve)
    await page.route(/\/prints-\w+\.js$/, async (route) => {
      await release.promise
      await route.fallback()
    })
    await page.evaluate(async (source) => {
      window.reader = mount()
      await reader.update('First article')
      reader.update(source, { theme: 'press' }).then((result) => { window.cancelled = result.diagnostics[0]?.code })
    }, markdown)
    await held
    await page.evaluate(async (action) => {
      if (action === 'update') await reader.update('Latest article')
      else reader[action]()
    }, action)
    await page.waitForFunction(() => window.cancelled)
    assert.equal(await page.evaluate(() => window.cancelled), 'E_CANCELLED')
    release.resolve()
    await page.evaluate(async () => {
      const { loadPlayers } = await import('/bootstrap.js')
      const target = document.createElement('div')
      target.dataset.print = 'halftone'
      await loadPlayers(target)
    })
    assert.equal(await page.locator('main').innerText(), { cancelPending: 'First article', destroy: '', update: 'Latest article' }[action])
  })
}
