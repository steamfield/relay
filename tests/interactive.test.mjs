import { test, before, after } from 'node:test'
import assert from 'node:assert/strict'
import { chromium } from 'playwright-core'
import { build } from 'esbuild'
import { compile, renderFigure } from '@steamfield/relay'
import { cases, value } from './fixtures.mjs'
import { server } from '../scripts/demo/server.mjs'
import { readFileSync } from 'node:fs'

const web = server()
let browser, url, player
before(async () => {
  await new Promise((resolve) => web.listen(0, '127.0.0.1', resolve))
  url = 'http://127.0.0.1:' + web.address().port + '/'
  browser = await chromium.launch()
  player = (
    await build({ entryPoints: ['@steamfield/relay/player'], bundle: true, write: false, globalName: 'Relay' })
  ).outputFiles[0].text
})
after(async () => {
  web.close()
  await browser?.close()
})
async function setup(t, phone = false) {
  const page = await browser.newPage(
    phone
      ? { viewport: { width: 360, height: 640 }, isMobile: true, hasTouch: true }
      : { viewport: { width: 1120, height: 840 } },
  )
  const errors = []
  page.on('pageerror', (error) => errors.push(error.message))
  page.setDefaultTimeout(6500)
  t.after(async () => {
    await page.close()
    assert.deepEqual(errors, [])
  })
  return page
}
async function mount(t, key = 'rr', source = cases[key]) {
  const page = await setup(t)
  const html = value(renderFigure(value(await compile(source)), { instanceId: 'qa' }))
  await page.setContent(html)
  for (const file of ['figure', 'interactive'])
    await page.addStyleTag({ path: new URL(import.meta.resolve('@steamfield/relay/' + file + '.css')).pathname })
  await page.addScriptTag({ content: player })
  await page.evaluate(() => {
    window.figure = document.querySelector('figure')
    window.original = figure.outerHTML
  })
  return page
}
test('a paused rr broadcast survives resize and focus switching, then teardown restores the actual poster', async (t) => {
  const page = await mount(t)
  const positions = () =>
    page.evaluate(() =>
      Array.from(figure.querySelectorAll('[data-packet]'), (dot) => {
        const path = figure.querySelector('[data-route="' + dot.dataset.packet + '"] path')
        const mid = path.getPointAtLength(path.getTotalLength() / 2)
        return [
          dot.dataset.packet,
          Math.hypot(mid.x - dot.cx.baseVal.value, mid.y - dot.cy.baseVal.value) < 0.05,
        ]
      }),
    )
  assert.deepEqual(
    await page.evaluate(() => {
      window.c = Relay.mount(figure).value
      const initial = c.snapshot()
      c.seek(350)
      return [initial.poster, initial.time, c.snapshot().time, figure.querySelector('.relay-play').textContent]
    }),
    [true, 0, 350, 'Continue'],
  )
  const expected = [
    ['one>mini', true],
    ['one>linux', true],
    ['one>spare', true],
  ]
  assert.deepEqual(await positions(), expected)
  await page.setViewportSize({ width: 360, height: 640 })
  await page.getByRole('button', { name: /Show full map/ }).click()
  assert.deepEqual(await positions(), expected)
  await page.getByRole('button', { name: /Focus on step/ }).click()
  assert.deepEqual(await positions(), expected)
  assert.deepEqual(
    await page.evaluate(() => {
      c.destroy()
      c.destroy()
      const restored = figure.outerHTML === original
      const fresh = Relay.mount(figure).value
      return [
        restored,
        c.seek(700).diagnostics[0].code,
        fresh.snapshot().poster,
        figure.querySelector('.relay-play').textContent,
      ]
    }),
    [true, 'E_LIFECYCLE', true, 'Play from start'],
  )
})
test('a reply sent back over the second of two links travels that link, from its far end', async (t) => {
  const source = 'flowchart LR\na[Shop] -- order --> b[Bank]\na e2@-- refund --> b\n%%@relay 1\n%%@step back "Refund"\n%%@send b -> a via e2 "Paid"'
  const page = await mount(t, 'refund', source)
  const seen = await page.evaluate(() => {
    const player = Relay.mount(figure).value
    return [200, 500].map((time) => {
      player.seek(time)
      const [dot, ...others] = figure.querySelectorAll('[data-packet]')
      const path = figure.querySelector('[data-route="e2"] path')
      const start = path.getPointAtLength(0)
      return [dot.dataset.packet, others.length, Math.hypot(dot.cx.baseVal.value - start.x, dot.cy.baseVal.value - start.y)]
    })
  })
  assert.deepEqual(seen.map(([link, others]) => [link, others]), [['e2', 0], ['e2', 0]])
  assert.ok(seen[0][2] > seen[1][2], 'it moves toward Shop')
})
test('malformed or repeated enhancement leaves the original DOM or active cursor untouched', async (t) => {
  const page = await mount(t, 'checkout')
  assert.deepEqual(
    await page.evaluate(() => {
      const outcomes = []
      for (const mutate of [
        (f) => f.querySelector('[data-node]').remove(),
        (f) => f.querySelector('[data-terminal]').remove(),
        (f) => f.querySelector('[data-relay-scene]').remove(),
        (f) => (f.querySelector('[data-relay-scene]').textContent = '{'),
        (f) => (f.dataset.metrics = 'future'),
        (f) => (f.id = 'bogus"id'),
      ]) {
        const f = figure.cloneNode(true)
        mutate(f)
        const original = f.outerHTML
        outcomes.push([Relay.mount(f).diagnostics[0].code, f.outerHTML === original])
      }
      for (const options of [
        null,
        [],
        { loop: 'yes' },
        { extra: false },
        {
          get autoplay() {
            throw Error('not data')
          },
        },
      ])
        outcomes.push([Relay.mount(figure, options).diagnostics[0].code, figure.outerHTML === original])
      const c = Relay.mount(figure).value
      c.select('saved')
      const duplicate = Relay.mount(figure)
      const before = c.snapshot()
      outcomes.push([
        duplicate.diagnostics[0].code,
        c.select('no').diagnostics[0].code,
        c.seek(NaN).diagnostics[0].code,
        before.time,
        c.snapshot().time,
      ])
      return outcomes
    }),
    [
      ...Array(6).fill(['E_PAYLOAD', true]),
      ...Array(5).fill(['E_INPUT', true]),
      ['E_LIFECYCLE', 'E_REFERENCE', 'E_INPUT', 7100, 7100],
    ],
  )
})
test('walkthrough pauses, print includes the original poster and returning keeps the cursor', async (t) => {
  const page = await mount(t, 'checkout')
  await page.evaluate(() => {
    window.c = Relay.mount(figure).value
    c.replay()
  })
  await page.waitForFunction(() => c.snapshot().time > 0)
  await page.locator('summary').click()
  await page.waitForFunction(() => figure.querySelector('.relay-play').innerText === 'Continue')
  const time = await page.evaluate(() => c.snapshot().time)
  await page.emulateMedia({ media: 'print' })
  await page.locator('.relay-preview').waitFor()
  assert.match(await page.locator('.relay-preview').innerText(), /The API waits for the store/)
  assert.equal(await page.locator('.relay-transcript:visible').count(), 1)
  await page.emulateMedia({ media: 'screen' })
  await page.locator('.relay-preview').waitFor({ state: 'detached' })
  assert.deepEqual(await page.evaluate(() => [c.snapshot().time, figure.querySelector('details').open]), [
    time,
    true,
  ])
  await page.emulateMedia({ media: 'print' })
  await page.locator('.relay-preview').waitFor()
  assert.equal(await page.locator('figcaption:visible').count(), 1, 'the second print has the text version once')
})
test('the local preview compiles edits in a worker, zooms into actual nodes and downloads the selected outcome', async (t) => {
  const page = await setup(t)
  await page.goto(url + '#shop')
  await page.locator('.relay-enter[aria-label="Explore Payments"]').click()
  await page.locator('.relay-camera').waitFor({ state: 'detached' })
  const text = await page.locator('#source').inputValue()
  await page.locator('#source').fill(text.replace('Charge API', 'Invoice API'))
  await page.locator('#source').press('Control+Enter')
  await page.locator('.relay-map:visible svg:visible').getByText('Invoice API', { exact: true }).waitFor()
  assert.equal(await page.locator('[data-relay-active]').getAttribute('data-relay-path'), 'shop.payments')
  await page.getByRole('button', { name: 'Back to Shop', exact: true }).click()
  await page.getByRole('button', { name: 'Paid', exact: true }).click()
  await page.waitForFunction(() => document.querySelector('.relay-scrub input').value === '8500')
  const download = page.waitForEvent('download')
  await page.locator('#save').click()
  const file = await download
  assert.match(file.suggestedFilename(), /paid\.svg/)
  const svg = readFileSync(await file.path(), 'utf8')
  assert.match(svg, /A later attempt succeeds/)
  assert.match(svg, /data-node="orders"[^>]*data-state="done"/)
  await page.locator('#source').fill(text.replace('%%@state orders running', '%%@state odrers running'))
  assert.equal(await page.locator('#save').isEnabled(), false)
  await page.locator('#render').click()
  await page.locator('#failure button').first().click()
  assert.equal(
    await page.locator('#source').evaluate((el) => el.value.slice(el.selectionStart, el.selectionEnd)),
    'odrers',
  )
  const diagnostic = JSON.parse(await page.locator('#failure pre').textContent()).diagnostics[0]
  assert.deepEqual(
    [diagnostic.code, diagnostic.actual, diagnostic.expected.includes('orders')],
    ['E_REFERENCE', 'odrers', true],
  )
})
test('phone step controls are reachable before the drawing and the first platform node is in view', async (t) => {
  const page = await setup(t, true)
  await page.goto(url + '#shop')
  const step = page.getByRole('button', { name: 'Charge', exact: true })
  await step.waitFor()
  const bounds = await step.boundingBox()
  const map = await page.locator('.relay-map:visible').boundingBox()
  assert.ok(bounds.y + bounds.height <= map.y, 'step must not strand the reader below the graph')
  await step.tap()
  await page.waitForFunction(() => document.querySelector('.relay-scrub input').value === '700')
  for (const key of ['platform', 'plain-platform']) {
    if (key === 'platform') await page.locator('[data-example=platform]').tap()
    else await page.selectOption('#more', key)
    await page.waitForFunction(() => {
      const el = document.querySelector('.relay-map [data-layout=compact] [data-node=web]')
      if (!el) return false
      const b = el.getBoundingClientRect()
      return b.width > 0 && b.x >= 0 && b.right <= innerWidth && b.y >= 0 && b.bottom < innerHeight
    })
  }
})

test('dragging along the story moves through it, and the keyboard can still set the time', async (t) => {
  const page = await mount(t, 'shop')
  await page.evaluate(() => {
    window.c = Relay.mount(figure).value
  })
  const time = () => page.evaluate(() => c.snapshot().time)
  const near = async (expected) => {
    const actual = await time()
    assert.ok(Math.abs(actual - expected) < 10, `expected about ${expected} ms, got ${actual}`)
  }
  // The link into "Pending" runs from the step's start, 3200 ms, to its outcome, 3900 ms.
  const from = await page.getByRole('button', { name: 'Charge', exact: true }).boundingBox()
  const to = await page.getByRole('button', { name: 'Pending', exact: true }).boundingBox()
  const start = from.x + from.width
  const moveTo = (share) => page.mouse.move(start + share * (to.x - start), to.y + to.height / 2)
  await moveTo(0.25)
  await page.mouse.down()
  await near(3375)
  await moveTo(0.75)
  await near(3725)
  await page.mouse.up()
  await moveTo(0.25)
  await near(3725)

  await page.getByRole('slider', { name: 'Playback time' }).press('Home')
  assert.equal(await time(), 0)
  await page.keyboard.press('ArrowRight')
  assert.equal(await time(), 1)
})

test('the story plays while only the drawing is on screen, and holds once that leaves too', async (t) => {
  const page = await mount(t, 'shop')
  await page.addStyleTag({ content: '.relay-controls { margin-top: 1200px } body { padding-bottom: 2000px }' })
  await page.evaluate(() => {
    window.c = Relay.mount(figure).value
    c.play()
    scrollTo(0, 0)
  })
  await page.waitForFunction(() => c.snapshot().time > 300)
  await page.evaluate(() => scrollTo(0, document.body.scrollHeight))
  // The observer reports on the next frames. After that the time must stand still.
  const settled = () =>
    page.evaluate(() => new Promise((done) => setTimeout(() => done(c.snapshot().time), 250)))
  const held = await settled()
  assert.equal(await settled(), held)
  assert.ok(held < 10000, 'the story must not have run to its end')
})

test('a blocked delivery uses the attention color for its trail, halo and packet', async (t) => {
  const page = await mount(t, 'shop')
  const marks = await page.evaluate(() => {
    figure.style.setProperty('--relay-light-attention', '#123456')
    Relay.mount(figure).value.seek(3500)
    const packet = figure.querySelector('[data-packet]')
    const trail = figure.querySelector('[data-route="payments>bank"] path:last-child')
    return [trail, packet.previousElementSibling, packet].map((mark) => {
      const paint = mark === trail ? 'stroke' : 'fill'
      return [mark.dataset[paint], getComputedStyle(mark)[paint]]
    })
  })
  assert.deepEqual(marks, Array(3).fill(['attention', 'rgb(18, 52, 86)']))
})

test('forced colors keep the track visible and distinguish the current step', async (t) => {
  const page = await mount(t, 'shop')
  await page.emulateMedia({ forcedColors: 'active' })
  const [track, current] = await page.evaluate(() => {
    Relay.mount(figure).value.seek(350)
    return [
      getComputedStyle(figure.querySelector('.relay-link')).backgroundImage,
      getComputedStyle(figure.querySelector('[aria-current=step]')).textDecorationLine,
    ]
  })
  assert.match(track, /linear-gradient/)
  assert.equal(current, 'underline')
})

test('a request does not disclose the future reply or report delivery before arrival', async (t) => {
  const page = await mount(t, 'shop')
  const history = await page.evaluate(() => {
    const c = Relay.mount(figure).value
    return [3500, 3900, 6400, 7099, 7100, 7800].map((ms) => {
      c.seek(ms)
      const svg = figure.querySelector('.relay-map svg')
      return [
        ms,
        svg.querySelector('[data-terminal="payments>bank"]').dataset.outcome,
        svg.textContent.includes('Approved'),
        svg.querySelector('[data-node=payments]').dataset.state,
      ]
    })
  })
  assert.deepEqual(history, [
    [3500, 'in-transit', false, 'running'],
    [3900, 'blocked', false, 'waiting'],
    [6400, 'in-transit', false, 'waiting'],
    [7099, 'in-transit', false, 'waiting'],
    [7100, 'in-transit', true, 'waiting'],
    [7800, 'delivered', true, 'done'],
  ])
})

test('a stale preview pauses and retains its exact revision until the document is repaired', async (t) => {
  const page = await setup(t)
  await page.goto(url + '#shop')
  const editor = page.locator('#source')
  await page.locator('.relay-play').click()
  await page.waitForFunction(() => document.querySelector('.relay-scrub input').valueAsNumber > 0)
  const markdown = await editor.inputValue()
  await editor.fill(markdown.replace('%%@state orders running', '%%@state odrers running'))
  assert.equal(await page.locator('.relay-play').innerText(), 'Continue')
  await page.locator('#render').click()
  await page.locator('#failure button').first().waitFor()
  assert.deepEqual(
    await page.evaluate(() => [
      document.querySelector('#figures').hasAttribute('data-stale'),
      document.querySelector('.relay-play')?.innerText,
      document.querySelector('#save').disabled,
    ]),
    [true, 'Continue', true],
  )
  await editor.fill(markdown)
  await page.locator('#render').click()
  await page.locator('#figures:not([data-stale]) .relay-play').waitFor()
  assert.deepEqual(
    await page.evaluate(() => [
      document.querySelector('.relay-play').innerText,
      document.querySelector('#save').disabled,
      document.querySelector('#failure').hidden,
    ]),
    ['Play from start', false, true],
  )
})

test('tablet plots keep the clock in view over the top and bottom of the map', async (t) => {
  const page = await mount(t)
  await page.setViewportSize({ width: 720, height: 640 })
  await page.evaluate(() => {
    document.body.style.margin = '16px'
    Relay.mount(figure)
  })
  const position = () =>
    page.locator('.relay-position').evaluate((el) => {
      const box = el.getBoundingClientRect()
      return [
        box.top >= 0,
        box.bottom <= innerHeight,
        document.elementFromPoint(box.left + 2, box.top + 2) === el,
      ]
    })
  assert.deepEqual(await position(), [true, true, true])
  await page.locator('.relay-map').evaluate((el) => el.scrollIntoView({ block: 'end' }))
  assert.deepEqual(await position(), [true, true, true])
})
test('reduced motion opens the walkthrough at mount and after a live change', async (t) => {
  const page = await mount(t)
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await page.evaluate(() => {
    window.c = Relay.mount(figure).value
  })
  const expanded = () => page.locator('.relay-transcript').isVisible()
  assert.equal(await expanded(), true)
  await page.emulateMedia({ reducedMotion: 'no-preference' })
  await page.locator('summary').click()
  assert.equal(await expanded(), false)
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await page.locator('.relay-transcript').waitFor()
  assert.equal(await expanded(), true)
})
test('a removed Shop does not transfer its Orders destination to the separate platform', async (t) => {
  const page = await setup(t)
  await page.goto(url + '#combined')
  await page.locator('.relay-enter[aria-label="Explore Orders"]').first().click()
  await page.locator('.relay-camera').waitFor({ state: 'detached' })
  const editor = page.locator('#source')
  await editor.fill((await editor.inputValue()).split('## Another system')[1])
  await page.locator('#render').click()
  await page.locator('#figures:not([data-stale]) .relay-path').waitFor({ state: 'attached' })
  assert.deepEqual(
    await page.locator('[data-relay-active]').evaluateAll((els) => els.map((el) => el.dataset.relayPath)),
    ['shop'],
  )
})

test('an unrelated graph addition retains the open destination of a uniquely named root', async (t) => {
  const page = await setup(t)
  await page.goto(url + '#shop')
  await page.locator('.relay-enter[aria-label="Explore Orders"]').click()
  await page.locator('.relay-camera').waitFor({ state: 'detached' })
  const editor = page.locator('#source')
  await editor.fill(
    (await editor.inputValue()).replace(
      '  checkout[Checkout]',
      '  wallet[Wallet] --> bank\n  checkout[Checkout]',
    ),
  )
  await page.locator('#render').click()
  await page.locator('#figures:not([data-stale]) .relay-path').waitFor()
  assert.deepEqual(
    await page.locator('[data-relay-active]').evaluateAll((els) => els.map((el) => el.dataset.relayPath)),
    ['shop.orders'],
  )
})

test('a tablet with wrapped delivery text keeps the last receipt reachable', async (t) => {
  const page = await mount(t, 'billing')
  await page.setViewportSize({ width: 720, height: 640 })
  await page.evaluate(() => {
    const c = Relay.mount(figure).value
    c.select('error')
    document.querySelector('.relay-deliveries').style.width = '192px'
    document.querySelector('.relay-stage').scrollIntoView()
  })
  const receipt = page.locator('.relay-deliveries button').last()
  await receipt.waitFor()
  const seen = await receipt.evaluate(async (btn) => {
    await new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)))
    const b = btn.getBoundingClientRect()
    return [
      btn.innerText.includes('Blocked'),
      document.elementFromPoint(b.left + 10, b.bottom - 5)?.closest('button') === btn,
    ]
  })
  assert.deepEqual(seen, [true, true])
})
