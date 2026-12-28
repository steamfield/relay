/** A page loads what draws a figure with a look, refuses one that doesn't fit, and works without what comes later. */
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { basename } from 'node:path'
import { after, before, test } from 'node:test'
import { build } from 'esbuild'
import { chromium } from 'playwright-core'
import { compile, renderFigure } from '@steamfield/relay'
import { decodeScene, encodeScene } from '@steamfield/relay/payload'
import { prepareDocument } from '@steamfield/relay/publish'
import { renderMarkdown } from '@steamfield/relay/reader'
import { value } from './fixtures.mjs'
import { fence, look } from './look-fixtures.mjs'
import { scene as conversation } from './sequence-play-fixtures.mjs'

const story = `flowchart LR
  shop[Shop] --> orders[Orders]
  %%@relay 1
  %%@view shop "Shop"
  %%@step ask "Shop asks Orders"
  %%@send shop -> orders "Order"
  %%@step answer "Orders answers"
  %%@send orders -> shop "Done"`
const connected = [
  story,
  'flowchart LR\n  stock[Stock] --> desk[Desk]\n  %%@relay 1\n  %%@view shop.orders',
  'flowchart LR\n  shelf[Shelf] --> box[Box]\n  %%@relay 1\n  %%@view shop.orders.stock\n' +
    '  %%@step pick "Shelf fills a box"\n  %%@send shelf -> box "Item"',
].map(fence).join('\n')
/** Every type writes its font, so the font tells whether a drawing has the look. */
const bitter = { ...look, font: 'bitter' }
const bitterFont = "'Relay Bitter', system-ui, sans-serif"
const css = ['figure', 'interactive']
  .map((name) => readFileSync(new URL(import.meta.resolve(`@steamfield/relay/${name}.css`)), 'utf8'))
  .join('\n')
const files = new Map()
let browser, flow

before(async () => {
  browser = await chromium.launch()
  flow = value(await compile(story))
  const bundle = await build({
    stdin: {
      contents: `import { mount, loadPlayers } from '@steamfield/relay/player'
        import { mountExplorer } from '@steamfield/relay/explorer'
        window.relay = { mount, loadPlayers, mountExplorer }
        window.loadReader = () => import('@steamfield/relay/reader')`,
      resolveDir: process.cwd(),
    },
    bundle: true, write: false, splitting: true, format: 'esm', outdir: 'out', chunkNames: '[name]-[hash]',
  })
  for (const file of bundle.outputFiles) files.set('/' + basename(file.path), file.text)
})
after(() => browser?.close())

const figure = (scene, chosen, id = 'qa') =>
  value(renderFigure(chosen ? { ...scene, look: chosen } : scene, { instanceId: id }))
const attribute = 'data-print="offset"'
/** Gives every figure of finished HTML a look, as a host with a theme publishes it. */
const themed = (html) => html
  .replaceAll('data-metrics="system-1"', `data-metrics="system-1" ${attribute}`)
  .replaceAll('data-relay-scene>{', `data-relay-scene>{"look":${JSON.stringify(bitter)},`)
const section = async () => value(await prepareDocument(connected, { instanceId: 'shop', strict: true })).roots[0].html

/**
 * Opens a page with the split bundle.
 *
 * @param missing - Names of files the server doesn't have, such as `sizes`.
 * @param held - Names of files that wait for `release`.
 */
async function open(t, html, { width = 1120, missing = [], held = [] } = {}) {
  const page = await browser.newPage({ viewport: { width, height: 900 } })
  const errors = []
  const requests = []
  let release
  const released = new Promise((resolve) => { release = resolve })
  page.on('pageerror', (error) => errors.push(error.message))
  t.after(async () => {
    release()
    await page.close()
    assert.deepEqual(errors, [])
  })
  page.setDefaultTimeout(8000)
  await page.route('https://relay.test/**', async (route) => {
    const path = new URL(route.request().url()).pathname
    if (path === '/') return route.fulfill({
      contentType: 'text/html',
      body: `<!doctype html><meta charset="utf-8"><style>body{margin:16px}${css}</style><main>${html}</main>` +
        '<script type="module" src="/stdin.js"></script>',
    })
    const name = path.slice(1).replace(/(-\w+)?\.js$/, '')
    requests.push(name)
    if (missing.includes(name) || !files.has(path)) return route.fulfill({ status: 404 })
    if (held.includes(name)) await released
    return route.fulfill({ contentType: 'text/javascript', body: files.get(path) })
  })
  await page.goto('https://relay.test/')
  await page.waitForFunction(() => window.relay)
  return { page, release, count: (name) => requests.filter((each) => each === name).length }
}

/** Loads what an element needs, mounts the first figure, plays it, and says how each of the three went. */
const start = (page, selector = 'main') => page.evaluate(async (selector) => {
  const loaded = await relay.loadPlayers(document.querySelector(selector))
  const mounted = relay.mount(document.querySelector('figure'))
  const played = mounted.value?.seek(1)
  return [loaded, mounted, played].map((result) => result && (result.ok || result.diagnostics[0].code))
}, selector)
const font = (page) => page.locator('.relay-stage svg[data-layout]').getAttribute('font-family')
/** Waits until every file the page asked for has come or failed. */
const settled = (page) => page.waitForLoadState('networkidle')

test('a figure with a look loads its print once and plays in it', async (t) => {
  const { page, count } = await open(t, figure(flow, bitter) + figure(flow, bitter, 'second'))
  assert.deepEqual(await start(page), [true, true, true])
  assert.equal(await font(page), bitterFont)
  assert.equal(await page.evaluate(async () => (await relay.loadPlayers(document.body)).ok), true)
  assert.equal(count('sizes'), 1)
})

test('a figure passed by itself loads its own print', async (t) => {
  const { page } = await open(t, figure(flow, bitter))
  assert.deepEqual(await start(page, 'figure'), [true, true, true])
  assert.equal(await font(page), bitterFont)
})

test('a page without a look downloads nothing of a theme', async (t) => {
  const { page, count } = await open(t, figure(flow))
  assert.deepEqual(await start(page), [true, true, true])
  await settled(page)
  assert.equal(count('sizes'), 0)
})

test('a print that doesn’t load leaves its figure a still that says so, and the other figures play', async (t) => {
  const html = figure(flow, bitter) + figure(conversation, undefined, 'talk') + figure(flow, undefined, 'plain')
  const { page } = await open(t, html, { missing: ['sizes'] })
  const said = await page.evaluate(async () => {
    const loaded = await relay.loadPlayers(document.body)
    const figures = [...document.querySelectorAll('figure')]
    const [still, ...others] = figures.map((each) => relay.mount(each).value)
    const answer = ({ code, message, repair }) => [code, message, repair]
    return {
      loaded: answer(loaded.diagnostics[0]),
      still: answer(still.play().diagnostics[0]),
      others: others.map((player) => player.seek(1).ok),
      stages: figures.map((each) => !!each.querySelector('.relay-stage')),
    }
  })
  assert.deepEqual(said, {
    loaded: ['E_RUNTIME', 'Could not load the code that draws the offset print.',
      'Check that the page serves every file of its bundle. The drawings stay readable without it.'],
    still: ['E_UNSUPPORTED', 'The code that plays this diagram isn’t loaded.', 'Await loadPlayers before mounting.'],
    others: [true, true],
    stages: [false, true, true],
  })
})

test('a type and a print that both fail are named in one message', async (t) => {
  const { page } = await open(t, figure(conversation, bitter), { missing: ['sizes', 'sequence'] })
  const message = await page.evaluate(async () => (await relay.loadPlayers(document.body)).diagnostics[0].message)
  // They fail in the order the files are answered.
  assert.ok([
    'Could not load the code that plays a sequence diagram or draws the offset print.',
    'Could not load the code that draws the offset print or plays a sequence diagram.',
  ].includes(message), message)
})

for (const [name, change] of [
  ['a print Relay doesn’t know', (html) => html.replace(attribute, 'data-print="neon"')],
  ['an empty print', (html) => html.replace(attribute, 'data-print=""')],
  ['the name of an object’s prototype', (html) => html.replace(attribute, 'data-print="__proto__"')],
  ['a look only in its data', (html) => html.replace(' ' + attribute, '')],
  ['another print in its attribute', (html) => html.replace(attribute, 'data-print="halftone"')],
  ['another print in its data', (html) => html.replace('"print":"offset"', '"print":"halftone"')],
  ['a print and no look in its data', (html) => html.replace(/"look":\{[^}]*\},?/, '')],
]) {
  test(`a figure with ${name} is refused and keeps its still`, async (t) => {
    const html = figure(flow, bitter)
    assert.notEqual(change(html), html)
    const { page } = await open(t, change(html))
    const markup = () => page.locator('figure').evaluate((each) => each.outerHTML)
    const still = await markup()
    assert.deepEqual(await start(page), [true, 'E_PAYLOAD', undefined])
    assert.equal(await markup(), still)
  })
}

for (const [name, change, location] of [
  ['a value Relay doesn’t know', (chosen) => { chosen.font = 'comic' }, '$.look.font'],
  ['a field too many', (chosen) => { chosen.glow = 'red' }, '$.look'],
  ['a field missing', (chosen) => { delete chosen.corners }, '$.look.corners'],
]) {
  test(`data whose look has ${name} is refused, and the answer says where`, () => {
    const data = JSON.parse(value(encodeScene({ ...flow, look })))
    change(data.look)
    const { ok, diagnostics } = decodeScene(JSON.stringify(data))
    assert.deepEqual([ok, diagnostics[0].code, diagnostics[0].location], [false, 'E_PAYLOAD', location])
  })
}

test('a still without a story only needs a print Relay knows', async (t) => {
  const map = value(await compile('flowchart LR\n  a[A] --> b[B]'))
  const html = figure(map, look) + figure(map, look, 'known').replace(attribute, 'data-print="halftone"') +
    figure(map, look, 'unknown').replace(attribute, 'data-print="neon"')
  const { page } = await open(t, html)
  const said = await page.evaluate(() => [...document.querySelectorAll('figure')].map((each) => {
    const mounted = relay.mount(each)
    return (mounted.ok ? mounted.value.play() : mounted).diagnostics[0].code
  }))
  assert.deepEqual(said, ['E_INPUT', 'E_INPUT', 'E_PAYLOAD'])
})

test('connected views play in their look, and stay stills when its print isn’t loaded', async (t) => {
  const { page } = await open(t, themed(await section()))
  const said = await page.evaluate(async () => {
    const root = document.querySelector('[data-relay-root]')
    const early = relay.mountExplorer(root).value
    const still = early.player().play().diagnostics[0].code
    early.destroy()
    await relay.loadPlayers(document.body)
    return [still, relay.mountExplorer(root).value.player().seek(1).ok]
  })
  assert.deepEqual(said, ['E_UNSUPPORTED', true])
  assert.equal(await font(page), bitterFont)
})

test('a connected story whose print isn’t loaded starts at its first part on a narrow page', async (t) => {
  const { page } = await open(t, themed(await section()), { width: 150 })
  await explore(page)
  // The player would scroll to the first part, so without one the explorer has to.
  await page.waitForFunction(() => [...document.querySelectorAll('.relay-map')].find((map) => map.clientWidth).scrollLeft > 0)
})

for (const [name, view, print] of [
  ['a still names a print Relay doesn’t know', 1, 'neon'],
  ['a story names another print than its data', 2, 'halftone'],
]) {
  test(`connected views all stay in the page when ${name}`, async (t) => {
    const parts = themed(await section()).split(attribute)
    assert.equal(parts.length, 4)
    const html = parts.slice(0, view + 1).join(attribute) + `data-print="${print}"` + parts.slice(view + 1).join(attribute)
    const { page } = await open(t, html)
    const code = await page.evaluate(async () => {
      await relay.loadPlayers(document.body)
      return relay.mountExplorer(document.querySelector('[data-relay-root]')).diagnostics[0].code
    })
    assert.equal(code, 'E_PAYLOAD')
    assert.equal(await page.locator('figure:visible').count(), 3)
  })
}

const explore = (page) => page.evaluate(() => {
  window.explorer = relay.mountExplorer(document.querySelector('[data-relay-root]')).value
})
/** Opens views one after the other without a pause, and says what's on the page right after. */
const move = (page, ...paths) => page.evaluate((paths) => {
  for (const path of paths) explorer.open(path)
  return {
    view: explorer.current(),
    cameras: document.querySelectorAll('.relay-camera').length,
    moving: document.querySelector('[data-relay-root]').getAnimations({ subtree: true }).length > 0,
    said: document.querySelector('.relay-location').textContent,
  }
}, paths)

test('a view that opens before the camera arrives changes at once, and the next one is animated', async (t) => {
  const { page, release } = await open(t, await section(), { held: ['camera'] })
  await explore(page)
  assert.deepEqual(await move(page, 'shop.orders'),
    { view: 'shop.orders', cameras: 0, moving: false, said: 'Orders inside Shop' })
  release()
  await settled(page)
  assert.equal(await page.locator('.relay-camera').count(), 0, 'the first move isn’t played late')
  const next = await move(page, 'shop')
  assert.deepEqual([next.view, next.cameras, next.moving], ['shop', 1, true])
})

test('on squared paper both layers of the camera bring their sheet, without the squares when colors are forced', async (t) => {
  const html = value(await prepareDocument(connected, { instanceId: 'shop', theme: 'blueprint' })).roots[0].html
  const { page } = await open(t, html)
  await page.evaluate(() => relay.loadPlayers(document.body))
  await explore(page)
  await settled(page)
  for (const [forcedColors, squared, path] of [['none', true, 'shop.orders'], ['active', false, 'shop']]) {
    await page.emulateMedia({ forcedColors })
    const layers = await page.evaluate((path) => {
      explorer.open(path)
      return [...document.querySelectorAll('.relay-camera > div')].map((layer) => {
        const { backgroundColor, backgroundImage } = getComputedStyle(layer)
        return [!/, 0\)$|transparent/.test(backgroundColor), backgroundImage.includes('linear-gradient')]
      })
    }, path)
    assert.deepEqual(layers, [[true, squared], [true, squared]], forcedColors)
    await page.locator('.relay-camera').waitFor({ state: 'detached' })
  }
})

test('without the camera’s file every view still opens, at once', async (t) => {
  const { page, count } = await open(t, await section(), { missing: ['camera'] })
  await explore(page)
  await settled(page)
  assert.equal(count('camera'), 1)
  assert.deepEqual(await move(page, 'shop.orders'),
    { view: 'shop.orders', cameras: 0, moving: false, said: 'Orders inside Shop' })
})

test('the second of two fast moves ends on its own view, with nothing left of the first', async (t) => {
  const { page } = await open(t, await section())
  await explore(page)
  await settled(page)
  const during = await move(page, 'shop.orders', 'shop.orders.stock')
  assert.deepEqual([during.view, during.cameras], ['shop.orders.stock', 1])
  await page.locator('.relay-camera').waitFor({ state: 'detached' })
  await page.locator('.relay-location').filter({ hasText: /^Stock inside/ }).waitFor({ state: 'attached' })
  assert.deepEqual(await page.locator('figure:visible').evaluateAll((all) =>
    all.map((each) => [each.id.slice(-3), getComputedStyle(each).opacity, each.getAnimations().length])),
  [['-v2', '1', 0]])
})

test('the step buttons work when the code for dragging doesn’t load', async (t) => {
  const { page, count } = await open(t, figure(flow), { missing: ['drag'] })
  assert.deepEqual(await start(page), [true, true, true])
  await settled(page)
  assert.equal(count('drag'), 1)
  await page.getByRole('button', { name: 'Answer', exact: true }).click()
  await page.getByRole('button', { name: 'Answer', exact: true, pressed: true }).waitFor()
})

test('the pinned names of a sequence take the font and the frame of the look', async (t) => {
  const html = figure(conversation, { ...bitter, corners: 'square', line: 'heavy' }) + figure(conversation, undefined, 'plain')
  const { page } = await open(t, html, { width: 390 })
  const names = await page.evaluate(async () => {
    await relay.loadPlayers(document.body)
    return [...document.querySelectorAll('figure')].map((each) => {
      relay.mount(each).value.seek(1)
      const { fontFamily, borderTopWidth, borderTopLeftRadius } = getComputedStyle(each.querySelector('.relay-name'))
      return [fontFamily, borderTopWidth, borderTopLeftRadius]
    })
  })
  assert.deepEqual(names, [
    ['"Relay Bitter", system-ui, sans-serif', '2px', '0px'],
    // The browser rounds 2.5px and 1.25px down to whole device pixels.
    ['system-ui, sans-serif', '1px', '4px'],
  ])
})

/** Mounts a reader whose worker answers with a themed article: an outline, its diagram, and the rest on `finish`. */
async function read(page) {
  const article = value(await renderMarkdown(fence(story), { instanceId: 'article' }))
  const [root] = article.roots
  const outline = article.html.replace(root.html, '').replace('data-relay-block="0"', 'data-relay-pending="0"')
  await page.evaluate(async ({ article, root, outline }) => {
    const { mountReader } = await loadReader()
    const worker = {
      terminate() {},
      postMessage({ operation, markdown }) {
        if (markdown === undefined) return
        const answer = (data) => worker.onmessage({ data: { operation, ...data } })
        window.finish = () => answer({ result: { ok: true, value: article, diagnostics: [] } })
        answer({ html: outline })
        answer({ ready: { index: 0, root } })
      },
    }
    window.reader = mountReader(document.querySelector('main'), { worker: () => worker }).value
    window.updated = reader.update('A themed article')
  }, {
    outline,
    root: { ...root, html: themed(root.html) },
    article: { ...article, html: themed(article.html) },
  })
}
/** Lets everything that doesn't wait for a file run. */
const turn = (page) => page.evaluate(() => new Promise((resolve) => setTimeout(resolve)))

test('a reader draws a themed diagram as soon as it’s ready, and the finished article keeps it', async (t) => {
  const { page, count } = await open(t, '')
  await read(page)
  await page.locator('.relay-stage').waitFor()
  assert.equal(await font(page), bitterFont)
  const kept = await page.evaluate(async () => {
    const early = document.querySelector('.relay-stage')
    finish()
    const { ok } = await updated
    return [ok, document.querySelector('.relay-stage') === early, reader.current().player.seek(1).ok]
  })
  assert.deepEqual(kept, [true, true, true])
  assert.equal(count('sizes'), 1)
})

test('an update waits for the print of its article', async (t) => {
  const { page, release } = await open(t, '', { held: ['sizes'] })
  await read(page)
  await page.evaluate(() => {
    window.done = false
    updated.then(() => { done = true })
    finish()
  })
  await turn(page)
  assert.equal(await page.evaluate(() => done), false)
  release()
  assert.deepEqual(await page.evaluate(async () => [(await updated).ok, reader.current().player.seek(1).ok]), [true, true])
})

test('an update that is cancelled while a print loads leaves the reader empty', async (t) => {
  const { page, release } = await open(t, '', { held: ['sizes'] })
  await read(page)
  await page.evaluate(() => finish())
  await turn(page)
  await page.evaluate(() => reader.cancelPending())
  release()
  assert.equal(await page.evaluate(async () => (await updated).diagnostics[0].code), 'E_CANCELLED')
  assert.equal(await page.locator('main figure').count(), 0)
})

test('a reader without the print keeps the article, and its diagram is a still that says so', async (t) => {
  const { page } = await open(t, '', { missing: ['sizes'] })
  await read(page)
  const said = await page.evaluate(async () => {
    finish()
    return [(await updated).ok, reader.current().player.play().diagnostics[0].code]
  })
  assert.deepEqual(said, [true, 'E_UNSUPPORTED'])
})
