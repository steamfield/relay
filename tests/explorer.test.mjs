import { test, before, after } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { chromium } from 'playwright-core'
import { build } from 'esbuild'
import { prepareDocument } from '@steamfield/relay/publish'
import { document as markdown, value } from './fixtures.mjs'

let browser, code
const articles = {}
const css = ['figure', 'interactive']
  .map((id) => readFileSync(new URL(import.meta.resolve('@steamfield/relay/' + id + '.css')), 'utf8'))
  .join('\n')
const block = (source, path) =>
  '~~~mermaid\nflowchart LR\n' + source + '\n%%@relay 1\n%%@view ' + path + '\n~~~'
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
  for (const [id, text] of Object.entries({
    platform: markdown('Examples/platform'),
    shop: markdown('Examples/shop'),
    second: markdown('Examples/shop'),
    group:
      block('subgraph orders[Orders]\na[API]\nend\na --> b', 'shop "Shop"') +
      '\n\n' +
      block('x --> y', 'shop.orders'),
  }))
    articles[id] = value(await prepareDocument(text, { instanceId: id, strict: true })).roots[0].html
})
after(async () => browser?.close())

async function setup(t, name, width = 1120, motion = 'reduce', options = {}) {
  const page = await browser.newPage({
    viewport: { width, height: width > 600 ? 900 : 640 },
    reducedMotion: motion,
    hasTouch: width <= 600,
  })
  t.after(() => page.close())
  page.setDefaultTimeout(3000)
  await page.setContent(
    '<style>body{margin:16px}' +
      css +
      '</style>' +
      name
        .split(' ')
        .map((key) => articles[key])
        .join(''),
  )
  await page.addScriptTag({ content: code })
  if (options !== null) {
    const result = await page.evaluate((opts) => {
      window.section = document.querySelector('section')
      const result = relay.mountExplorer(section, opts)
      if (!result.ok) return result
      window.explorer = result.value
      return result.value.current()
    }, options)
    assert.equal(typeof result, 'string', JSON.stringify(result))
  }
  return page
}
const click = (page, name) => page.getByRole('button', { name, exact: true }).click()
const mapTarget = (page, name) =>
  page.locator('.relay-map:visible').getByRole('button', { name: 'Explore ' + name, exact: true })
const state = (page) =>
  page.evaluate(() => [
    explorer.current(),
    section.querySelector('[role=heading]').textContent,
    document.activeElement.getAttribute('aria-label') ?? document.activeElement.textContent,
    section.querySelector('nav>button:not([hidden])')?.getAttribute('aria-label'),
  ])
test('the whole parent map scales toward Orders and the camera reverses on return', async (t) => {
  const page = await setup(t, 'platform', 1120, 'no-preference')
  for (const back of [false, true]) {
    const trace = await page.evaluate((out) => {
      const button = section.querySelector(
        '[aria-label="' + (out ? 'Back to Shop platform' : 'Explore Orders') + '"]',
      )
      const bounds = (element) => {
        const { left, top, width, height } = element.getBoundingClientRect()
        return [left, top, width, height].map(Math.round)
      }
      const map = () => [...section.querySelectorAll('.relay-map')].find((el) => el.clientWidth)
      const before = bounds(map())
      button.click()
      const after = bounds(map())
      const parent = section.querySelector('.relay-parent')
      const interior = section.querySelector('.relay-interior')
      if (!parent || !interior) throw new Error('Missing camera for ' + button.ariaLabel)
      const animations = section.getAnimations({ subtree: true })
      const frames = [0, 0.42, 1].map((t) => {
        for (const animation of animations) {
          animation.pause()
          animation.currentTime = animation.effect.getTiming().duration * t
        }
        return [bounds(parent), bounds(interior)]
      })
      for (const animation of animations) animation.finish()
      return { before, after, frames: out ? frames.reverse() : frames }
    }, back)
    const [first, middle, end] = trace.frames
    assert.deepEqual(first[0], back ? trace.after : trace.before)
    assert.deepEqual(end[1], back ? trace.before : trace.after)
    assert.ok(middle[0][2] > first[0][2] * 1.35 && end[0][2] > middle[0][2])
    await page.locator('.relay-camera').waitFor({ state: 'detached' })
  }
  assert.deepEqual(await state(page), ['shop', 'Shop platform', 'Explore Orders', 'Views'])
})

test('phone touch, keyboard, resize and print retain the right level and restore static content', async (t) => {
  const page = await setup(t, 'platform', 360)
  await mapTarget(page, 'Orders').tap()
  assert.deepEqual(await state(page), ['shop.orders', 'Orders', 'Orders', 'Back to Shop platform'])
  await mapTarget(page, 'Payment client').press('Enter')
  assert.deepEqual(await state(page), [
    'shop.orders.payclient',
    'Payment client',
    'Payment client',
    'Back to Orders',
  ])
  assert.ok(await page.getByRole('button', { name: 'Views' }).isVisible())
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth), 360)
  await page.emulateMedia({ media: 'print' })
  const titles = () => page.locator('figure:visible figcaption strong').allTextContents()
  assert.deepEqual(await titles(), ['Shop platform', 'Orders', 'Payment client'])
  await page.emulateMedia({ media: 'screen' })
  await page.setViewportSize({ width: 1120, height: 840 })
  await click(page, 'Back to Orders')
  assert.deepEqual(await state(page), [
    'shop.orders',
    'Orders',
    'Explore Payment client',
    'Back to Shop platform',
  ])
  await click(page, 'Shop platform')
  assert.deepEqual(await titles(), ['Shop platform'])
  await page.evaluate(() => {
    explorer.destroy()
    explorer.destroy()
  })
  assert.deepEqual(await titles(), ['Shop platform', 'Orders', 'Payment client'])
  assert.equal(await page.getByRole('button').count(), 0)
})
test('a group opens by its header and a retained missing path falls back to that group', async (t) => {
  const page = await setup(t, 'group', 1120, 'reduce', { path: 'shop.orders.removed' })
  assert.equal(await page.evaluate(() => explorer.current()), 'shop.orders')
  await click(page, 'Back to Shop')
  const target = mapTarget(page, 'Orders')
  await target.press('Space')
  assert.deepEqual(await state(page), ['shop.orders', 'Orders', 'Orders', 'Back to Shop'])
})
test('a host opens views without moving focus or scroll, and Back still returns to the opened part', async (t) => {
  const page = await setup(t, 'platform', 1120, 'reduce')
  const place = () =>
    page.evaluate(() => [explorer.current(), document.activeElement.id, Math.round(window.scrollY)])
  await page.evaluate(() => {
    // The browser would otherwise shift the page itself when the diagram above it changes height.
    document.documentElement.style.overflowAnchor = 'none'
    document.body.insertAdjacentHTML(
      'beforeend',
      '<button id="elsewhere">Elsewhere</button><div style="height:3000px"></div>',
    )
    elsewhere.focus({ preventScroll: true })
    window.scrollTo(0, 400)
  })
  const open = (path) =>
    page.evaluate((path) => {
      const result = explorer.open(path)
      return result.ok || result.diagnostics[0].code
    }, path)
  assert.equal(await open('shop.orders'), true)
  assert.deepEqual(await place(), ['shop.orders', 'elsewhere', 400])
  await click(page, 'Back to Shop platform')
  assert.equal((await state(page))[2], 'Explore Orders')

  assert.equal(await open('shop.orders'), true)
  await page.evaluate(() => {
    elsewhere.focus({ preventScroll: true })
    window.scrollTo(0, 400)
  })
  assert.equal(await open('shop'), true)
  assert.deepEqual(await place(), ['shop', 'elsewhere', 400])
  assert.equal(await open('shop.nowhere'), 'E_REFERENCE')
  assert.equal(await page.evaluate(() => explorer.current()), 'shop')
  await page.evaluate(() => explorer.destroy())
  assert.equal(await open('shop.orders'), 'E_LIFECYCLE')
})
test('an interrupted entrance is skipped, while operating an entering view commits it', async (t) => {
  const page = await setup(t, 'shop', 1120, 'no-preference')
  const path = await page.evaluate(() => {
    const trigger = (name) => section.querySelector('[aria-label="' + name + '"]').click()
    trigger('Explore Payments')
    trigger('Views')
    ;[...section.querySelectorAll('nav li button')].find((b) => b.textContent === 'Orders').click()
    const skipped = [explorer.current(), section.querySelector('nav button').ariaLabel]
    trigger('Back to Shop')
    trigger('Explore Payments')
    trigger('Explore Retries')
    return [skipped, explorer.current(), section.querySelector('nav button').ariaLabel]
  })
  assert.deepEqual(path, [['shop.orders', 'Back to Shop'], 'shop.payments.retry', 'Back to Payments'])
  await page.locator('.relay-camera').waitFor({ state: 'detached' })
  await click(page, 'Views')
  await click(page, 'Orders')
  assert.deepEqual(await state(page), ['shop.orders', 'Orders', 'Orders', 'Back to Retries'])
  await click(page, 'Back to Retries')
  assert.deepEqual(await state(page), [
    'shop.payments.retry',
    'Retries',
    'Views',
    'Back to Payments',
  ])
  await click(page, 'Shop')
  assert.equal(await page.evaluate(() => explorer.current()), 'shop')
  assert.equal(await page.getByRole('button', { name: /Back to/ }).count(), 0)
})
test('a half-delivered transfer survives another story, then settles when motion is disabled inside', async (t) => {
  const page = await setup(t, 'shop second', 1120, 'no-preference')
  const snapshot = () =>
    page.evaluate(() => [
      explorer.player().snapshot().time,
      section.querySelector('.relay-play').textContent,
      section.querySelector('[data-packet]')?.getAttribute('data-packet') ?? null,
    ])
  await page.evaluate(() => {
    window.other = relay.mountExplorer(document.querySelectorAll('section')[1]).value
    explorer.player().seek(350)
    window.old = explorer.player()
  })
  assert.deepEqual(await snapshot(), [350, 'Continue', 'orders>payments'])
  const root = page.locator('section').first()
  await mapTarget(root, 'Payments').click()
  await mapTarget(root, 'Retries').click()
  assert.equal(await page.evaluate(() => old.seek(0).diagnostics[0].code), 'E_LIFECYCLE')
  await page.evaluate(() => explorer.player().seek(999999))
  await click(root, 'Back to Payments')
  await click(root, 'Back to Shop')
  assert.deepEqual(await snapshot(), [350, 'Continue', 'orders>payments'])
  await mapTarget(root, 'Payments').click()
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await page.waitForFunction(() => other.player().snapshot().reduced)
  await click(root, 'Back to Shop')
  await page.emulateMedia({ reducedMotion: 'no-preference' })
  await root.locator('.relay-play').waitFor()
  assert.deepEqual(await snapshot(), [700, 'Continue', null])
  assert.deepEqual(await page.evaluate(() => [other.current(), other.player().snapshot().poster]), [
    'shop',
    true,
  ])
})
test('malformed roots and bad options keep every figure readable without partial enhancement', async (t) => {
  const page = await setup(t, 'platform', 1120, 'reduce', null)
  const outcomes = await page.evaluate(() => {
    const source = document.querySelector('section')
    return [
      (root) => root.querySelector('[data-node=orders]').remove(),
      (root) => root.append(root.querySelector('figure').cloneNode(true)),
      (root) => (root.querySelectorAll('figure')[1].id = 'foreign'),
      (root) => root.querySelector('[data-relay-index]').remove(),
      (root) => (root.querySelector('[data-relay-index]').textContent = '{}'),
      () => ({ loop: 'wrong' }),
      () => ({ path: 42 }),
      () => ({ unknown: true }),
    ].map((change) => {
      const root = source.cloneNode(true)
      document.body.append(root)
      const opts = change(root)
      const before = root.innerHTML
      const result = relay.mountExplorer(root, typeof opts === 'object' ? opts : {})
      const outcome = [
        result.diagnostics?.[0].code,
        root.innerHTML === before,
        [...root.querySelectorAll('figure')].every((fig) => fig.clientWidth > 0),
      ]
      root.remove()
      return outcome
    })
  })
  assert.deepEqual(
    outcomes,
    ['E_PAYLOAD', 'E_PAYLOAD', 'E_PAYLOAD', 'E_PAYLOAD', 'E_PAYLOAD', 'E_INPUT', 'E_INPUT', 'E_INPUT'].map(
      (code) => [code, true, true],
    ),
  )
})
test('the complete Shop transfer resumes once from the frozen point after playing a child story', async (t) => {
  const page = await setup(t, 'shop', 1120, 'no-preference')
  await page.evaluate(() => {
    explorer.player().seek(350)
    window.saved = section.querySelector('[data-packet]').getAttribute('cx')
  })
  await mapTarget(page, 'Payments').click()
  await mapTarget(page, 'Retries').click()
  await click(page, 'Play from start')
  await page.locator('.relay-controls button.relay-play').filter({ hasText: 'Pause' }).waitFor()
  await page.evaluate(() => explorer.player().seek(999999))
  await click(page, 'Back to Payments')
  await click(page, 'Back to Shop')
  const frozen = await page.evaluate(() => [
    explorer.player().snapshot().time,
    section.querySelector('[data-packet]').getAttribute('cx') === saved,
  ])
  assert.deepEqual(frozen, [350, true])
  await page.evaluate(() => {
    window.deliveries = []
    let previous = 'idle'
    section.addEventListener(
      'relay-draw',
      (e) => {
        const state = e.target.querySelector('[data-node=payments]').dataset.state
        if (state !== previous) deliveries.push(state)
        previous = state
      },
      true,
    )
  })
  await click(page, 'Continue')
  await page.waitForFunction(() => explorer.player().snapshot().time >= 800)
  await page.evaluate(() => explorer.player().pause())
  assert.deepEqual(await page.evaluate(() => deliveries), ['running'])
})
test('a bad metric in an inactive child aborts the entire mount before any mutation', async (t) => {
  const page = await setup(t, 'platform', 1120, 'reduce', null)
  assert.deepEqual(
    await page.evaluate(() => {
      const root = document.querySelector('section')
      root.querySelectorAll('figure')[1].dataset.metrics = 'bad'
      const before = root.innerHTML
      const result = relay.mountExplorer(root)
      return [result.diagnostics?.[0]?.code, root.innerHTML === before]
    }),
    ['E_PAYLOAD', true],
  )
})
test('a wide Platform can shrink into a scrollable phone map and preserves both scroll offsets on return', async (t) => {
  const page = await setup(t, 'platform')
  await page.setViewportSize({ width: 360, height: 640 })
  const map = page.locator('.relay-map:visible')
  await page.waitForFunction(() =>
    [...section.querySelectorAll('.relay-map')].some(
      (m) => m.clientWidth && m.clientHeight < m.scrollHeight && m.clientWidth < m.scrollWidth,
    ),
  )
  assert.deepEqual(
    await map.evaluate((m) => {
      const area = m.getBoundingClientRect()
      const svg = [...m.querySelectorAll('svg')].find((el) => el.getClientRects().length)
      return [...svg.querySelectorAll('[data-node]')]
        .filter((el) => {
          const box = el.getBoundingClientRect()
          return (
            box.top >= area.top &&
            box.bottom <= area.bottom &&
            box.left >= area.left &&
            box.right <= area.right
          )
        })
        .map((el) => el.dataset.node)
    }),
    ['web', 'cdn', 'mobile', 'gateway'],
  )
  await mapTarget(page, 'Orders').scrollIntoViewIfNeeded()
  const initial = await map.evaluate((m) => [m.scrollLeft, m.scrollTop])
  await mapTarget(page, 'Orders').click()
  await click(page, 'Back to Shop platform')
  assert.deepEqual(await map.evaluate((m) => [m.scrollLeft, m.scrollTop]), initial)
})

test('the disclosure opens separately from navigation and a poster round trip preserves Play from start', async (t) => {
  const page = await setup(t, 'shop')
  await click(page, 'Views')
  const disclosure = page.getByRole('button', { name: 'Children of Payments' })
  await disclosure.press('Enter')
  assert.deepEqual(await page.locator('.relay-outline button:visible').allTextContents(), [
    '−',
    'Shop',
    '+',
    'Payments',
    'Orders',
  ])
  assert.equal(await page.evaluate(() => explorer.current()), 'shop')
  await disclosure.press('Escape')
  assert.equal(await page.evaluate(() => document.activeElement.ariaLabel), 'Views')
  await click(page, 'Views')
  await click(page, 'Payments')
  await click(page, 'Views')
  assert.deepEqual(await page.locator('.relay-outline button:visible').allTextContents(), [
    '−',
    'Shop',
    '−',
    'Payments',
    'Retries',
    'Orders',
  ])
  await page.keyboard.press('Escape')
  await click(page, 'Back to Shop')
  assert.deepEqual(
    await page.evaluate(() => [
      explorer.current(),
      explorer.player().snapshot().time,
      document.activeElement.ariaLabel,
      section.querySelector('.relay-play').textContent,
    ]),
    ['shop', 0, 'Views', 'Play from start'],
  )
})

test('a quote in a part ID survives starting inside it, going back and opening it again', async (t) => {
  const source = block('API"x[Orders]', 'shop "Shop"') + '\n\n' + block('x --> y', 'shop."API\\"x"')
  articles.quoted = value(await prepareDocument(source, { strict: true })).roots[0].html
  const page = await setup(t, 'quoted', 1120, 'reduce', { path: 'shop.API%22x' })
  assert.equal(await page.evaluate(() => explorer.current()), 'shop.API%22x')
  await click(page, 'Back to Shop')
  await mapTarget(page, 'Orders').click()
  assert.equal(await page.evaluate(() => explorer.current()), 'shop.API%22x')
})

test('opening a view that cannot be shown says so, then and afterwards, and leaves the page readable', async (t) => {
  const page = await setup(t, 'group')
  const open = (path) =>
    page.evaluate((path) => {
      const { ok, diagnostics } = explorer.open(path)
      return ok || diagnostics.map(({ code }) => code)
    }, path)
  assert.equal(await open('shop.orders'), true)
  assert.equal(await open('shop'), true)
  await page.evaluate(() => section.querySelectorAll('figure')[1].querySelector('[data-layout=compact]').remove())
  assert.deepEqual(await open('shop.orders'), ['E_PAYLOAD'])
  assert.deepEqual(await open('shop'), ['E_PAYLOAD'])
  assert.equal(await page.locator('figure:visible').count(), 2)
})

test('a page opened at the address of a view shows it, and a reload keeps the reader’s place', async (t) => {
  const page = await browser.newPage({ viewport: { width: 1120, height: 900 }, reducedMotion: 'reduce' })
  t.after(() => page.close())
  page.setDefaultTimeout(3000)
  const room = '<p style="height:1500px">Some text</p>'
  await page.route('https://relay.test/', (route) => route.fulfill({
    contentType: 'text/html',
    body: `<!doctype html><meta charset="utf-8"><style>${css}</style>${room}${articles.shop}${room}<script>${code}</script>`,
  }))
  const orders = articles.shop.match(/"path":"shop.orders"[^}]*?"figureId":"([^"]+)"/)
    ?? articles.shop.match(/"figureId":"([^"]+)","path":"shop.orders"/)
  // After the browser has scrolled, as when a page loads its scripts late.
  const mount = () => page.evaluate(() => relay.mountExplorer(document.querySelector('section')).ok)
  await page.goto('https://relay.test/#' + orders[1])
  await mount()
  const drawing = page.locator('[data-relay-path="shop.orders"] .relay-map:visible')
  const top = () => drawing.evaluate((el) => Math.round(el.getBoundingClientRect().top))
  await drawing.waitFor()
  const near = await top()
  assert.ok(near >= 0 && near < 450, `the drawing is at ${near}`)
  await page.evaluate(() => scrollTo(0, 300))
  await page.reload()
  await page.waitForFunction(() => scrollY === 300)
  await mount()
  await drawing.waitFor()
  assert.equal(await page.evaluate(() => scrollY), 300)
})
