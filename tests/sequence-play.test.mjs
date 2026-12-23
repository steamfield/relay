/** What a reader can play, inspect and return to on a published page. */
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { automaticScene, scene } from './sequence-play-fixtures.mjs'
import { button, connected, figure, flowchart, open } from './sequence-page.mjs'

const first = 'Payments asks the bank to charge the card'
const play = (page) => page.getByRole('button', { name: /^Play( from start)?$/ }).click()
const time = (page) => page.evaluate(() => player.snapshot().time)
const packet = (page) => page.locator('.relay-map [data-packet]').getAttribute('data-packet')

function preview() {
  const input = structuredClone(scene)
  delete input.story.whole
  return input
}

async function whole(page) {
  const svg = page.locator('figure:visible .relay-map:visible svg[data-layout]:visible')
  const words = await svg.locator('text').allTextContents()
  for (const label of ['Pay for order', 'Charge $42', 'Approved', 'Paid', 'Declined'])
    assert.ok(words.includes(label), label)
  assert.doesNotMatch(words.join(' '), /not this time/i)
  assert.equal(await svg.locator('[data-node=payments]').getAttribute('data-state'), 'idle')
  assert.equal(await svg.locator('[data-packet]').count(), 0)
  assert.equal(await page.locator('.relay-preview:visible').count(), 0)
}

async function unstarted(page) {
  await whole(page)
  assert.equal(await page.locator('[aria-current=step]').count(), 0)
  assert.match(await page.locator('.relay-position').innerText(), /\b2 steps\b/i)
  assert.ok(await page.getByRole('heading', { name: first }).isVisible())
  assert.equal(await page.locator('.relay-deliveries button:visible').count(), 0)
}

test('a flowchart needs no additional player file', async (t) => {
  const requests = []
  const page = await open(t, { html: flowchart(), requests })
  assert.ok(await page.locator('.relay-map:visible').getByText('Receipt').first().isVisible())
  assert.deepEqual(requests, [])
})

test('two sequences share one download and keep independent playheads', async (t) => {
  const requests = []
  const html = figure() + figure(automaticScene(2), 'other')
  const page = await open(t, { html, requests })
  const positions = await page.evaluate(async () => {
    const other = document.querySelector('#other')
    const loaded = await relay.loadPlayers(other)
    const second = relay.mount(other).value
    player.seek(350)
    second.seek(2150)
    return [loaded.ok, player.snapshot().time, second.snapshot().time]
  })
  assert.deepEqual(requests, ['/sequence.js'])
  assert.deepEqual(positions, [true, 350, 2150])
  const packets = await page.locator('[data-packet]').evaluateAll((dots) => dots.map((d) => d.dataset.packet))
  assert.deepEqual(packets, ['checkout>payments', 'payments>checkout'])
})

test('a failed sequence download reports a runtime error and leaves the article intact', async (t) => {
  const page = await open(t, { load: false, mount: false, missing: true })
  const result = await page.evaluate(() => relay.loadPlayers(figure))
  assert.deepEqual(result.diagnostics.map((d) => d.code), ['E_RUNTIME'])
  assert.match(result.diagnostics[0].message, /load/i)
  assert.ok(await page.evaluate(() => original === figure.outerHTML))
  await whole(page)
})

for (const [where, render] of [['alone', figure], ['in an explorer', connected]]) {
  test('an unloaded sequence stays readable and declines playback ' + where, async (t) => {
    const page = await open(t, { html: render(), load: false })
    const codes = await page.evaluate(() =>
      [player.play(), player.pause(), player.replay(), player.seek(350), player.select('charge')]
        .map((r) => r.diagnostics[0].code))
    assert.deepEqual(codes, Array(5).fill('E_UNSUPPORTED'))
    await whole(page)
    assert.ok(await page.locator('.relay-transcript').isVisible())
    assert.equal(await page.locator('.relay-controls').count(), 0)
  })

  for (const [problem, input] of [
    ['a chosen moment without its preview', preview()],
    ['a whole still with a preview', scene],
  ]) {
    test('mount refuses ' + problem + ' ' + where, async (t) => {
      const page = await open(t, { html: render(input), mount: false })
      const result = await page.evaluate(() => {
        const preview = figure.querySelector('.relay-preview')
        if (preview) preview.remove()
        else figure.insertAdjacentHTML('afterbegin', '<div class="relay-preview">Step 1 of 2</div>')
        return section ? relay.mountExplorer(section) : relay.mount(figure)
      })
      assert.deepEqual(result.diagnostics.map((d) => d.code), ['E_PAYLOAD'])
      assert.ok(await page.locator('#qa, #shop-v0').isVisible())
    })
  }
}

test('a missing phone row refuses playback before hiding the still', async (t) => {
  const page = await open(t, { mount: false })
  const result = await page.evaluate(() => {
    const data = figure.querySelector('[data-relay-scene]')
    const saved = JSON.parse(data.textContent)
    saved.layouts.compact.sequence.rows.pop()
    data.textContent = JSON.stringify(saved)
    return relay.mount(figure)
  })
  assert.equal(result.ok, false)
  assert.deepEqual(result.diagnostics.map((d) => d.code), ['E_PAYLOAD'])
  await whole(page)
})

test('without scripts the whole conversation and transcript are readable', async (t) => {
  const page = await open(t, { scripts: false })
  await whole(page)
  assert.ok(await page.locator('.relay-transcript').isVisible())
})

test('mount shows the whole conversation with no selected step', async (t) => {
  await unstarted(await open(t))
})

test('Back before Play returns to the whole conversation', async (t) => {
  const page = await open(t, { html: connected(), reducedMotion: 'reduce' })
  await button(page.locator('.relay-map:visible'), 'Explore Payments').click()
  await button(page, 'Back to Shop').click()
  await unstarted(page)
})

test('a chosen first step keeps its preview on return and in print', async (t) => {
  const page = await open(t, { html: connected(preview()), reducedMotion: 'reduce' })
  for (const visit of ['initial', 'return']) {
    if (visit === 'return') {
      await button(page.locator('.relay-map:visible'), 'Explore Payments').click()
      await button(page, 'Back to Shop').click()
    }
    assert.match(await page.locator('.relay-position').innerText(), /Preview.*Step 1 of 2/i)
    assert.equal(await page.locator('[aria-current=step]').innerText(), 'Charge')
  }
  await page.emulateMedia({ media: 'print' })
  await page.locator('#shop-v0 .relay-preview').waitFor()
  assert.match(await page.locator('#shop-v0 .relay-preview').innerText(), /Step 1 of 2.*Payments asks/)
})

test('printing in transit shows the whole still and leaves the screen playhead alone', async (t) => {
  const page = await open(t)
  await page.evaluate(() => player.seek(3550))
  assert.equal(await packet(page), 'bank>payments')
  await page.emulateMedia({ media: 'print' })
  await page.locator('.relay-transcript:visible').waitFor()
  await whole(page)
  await page.emulateMedia({ media: 'screen' })
  await page.locator('.relay-controls').waitFor()
  assert.equal(await time(page), 3550)
  assert.equal(await packet(page), 'bank>payments')
})

test('destroy restores the original whole still and walkthrough', async (t) => {
  const page = await open(t)
  await page.evaluate(() => player.seek(350))
  assert.equal(await packet(page), 'checkout>payments')
  assert.ok(await page.evaluate(() => {
    player.destroy()
    return figure.outerHTML === original
  }))
  await whole(page)
})

test('Play starts with the first message and Pause holds the dot until Continue', async (t) => {
  const page = await open(t, { clock: true })
  await play(page)
  await page.clock.runFor(352)
  await button(page, 'Pause').click()
  const paused = await time(page)
  assert.ok(paused > 0 && paused < 700)
  assert.equal(await packet(page), 'checkout>payments')
  await page.clock.runFor(704)
  assert.equal(await time(page), paused)
  await button(page, 'Continue').press('Space')
  await page.clock.runFor(512)
  assert.equal(await packet(page), 'payments>bank')
})

test('dragging through a step changes messages and the slider can rewind by keyboard', async (t) => {
  const page = await open(t)
  const box = await page.locator('.relay-link').last().boundingBox()
  const move = (fraction) => page.mouse.move(box.x + box.width * fraction, box.y + box.height / 2)
  await move(0.25)
  await page.mouse.down()
  assert.equal(await packet(page), 'bank>payments')
  await move(0.75)
  await page.mouse.up()
  assert.equal(await packet(page), 'payments>checkout')
  await page.getByRole('slider').press('Home')
  await page.keyboard.press('ArrowRight')
  assert.equal(await time(page), 1)
  assert.equal(await packet(page), 'checkout>payments')
})

test('with reduced motion Next starts at Charge and step keys inspect settled outcomes', async (t) => {
  const page = await open(t, { reducedMotion: 'reduce' })
  assert.equal(await page.locator('.relay-play').isVisible(), false)
  assert.ok(await page.locator('.relay-transcript').isVisible())
  for (const [action, step, ms] of [
    ['Next step', 'Charge', 1400], ['Next step', 'Answer', 4600], ['Previous step', 'Charge', 1400],
  ]) {
    await button(page, action).press('Enter')
    assert.equal(await time(page), ms)
    assert.equal(await page.locator('[aria-current=step]').innerText(), step)
    assert.equal(await page.locator('[data-packet]').count(), 0)
  }
})

test('switching to reduced motion settles the playing step and stops playback', async (t) => {
  const page = await open(t, { clock: true })
  await play(page)
  await page.clock.runFor(352)
  assert.equal(await packet(page), 'checkout>payments')
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await page.locator('.relay-transcript').waitFor()
  assert.equal(await time(page), 1400)
  assert.equal(await page.locator('[data-packet]').count(), 0)
  await page.emulateMedia({ reducedMotion: 'no-preference' })
  await button(page, 'Continue').waitFor()
  await page.clock.runFor(704)
  assert.equal(await time(page), 1400)
})

test('leaving during a delivery returns to the same paused moment', async (t) => {
  const page = await open(t, { html: connected(), clock: true })
  await play(page)
  await page.clock.runFor(1056)
  const moment = await time(page)
  assert.equal(await packet(page), 'payments>bank')
  await button(page.locator('.relay-map:visible'), 'Explore Payments').click()
  await button(page, 'Back to Shop').click()
  await page.locator('.relay-camera').waitFor({ state: 'detached' })
  await page.clock.runFor(704)
  assert.equal(await page.evaluate(() => explorer.player().snapshot().time), moment)
  assert.equal(await packet(page), 'payments>bank')
  assert.ok(await button(page, 'Continue').isVisible())
})

test('automatic playback counts messages instead of offering a button for each', async (t) => {
  const page = await open(t, { html: figure(automaticScene(60)) })
  const controls = page.locator('.relay-controls')
  assert.match(await page.locator('.relay-position').innerText(), /\b60 messages\b/i)
  assert.equal(await controls.locator('.relay-steps button').count(), 2)
})

test('the automatic count and slider describe the selected message', async (t) => {
  const page = await open(t, { html: figure(automaticScene(60)) })
  const controls = page.locator('.relay-controls')
  await page.evaluate(() => player.select('message-14'))
  assert.match(await controls.innerText(), /\b14 of 60\b/)
  assert.equal(await page.getByRole('slider').getAttribute('aria-valuetext'),
    'Payments to Checkout: Answer 14')
  await button(page, 'Previous step').click()
  assert.match(await controls.innerText(), /\b13 of 60\b/)
  await button(page, 'Next step').click()
  assert.match(await controls.innerText(), /\b14 of 60\b/)
})

test('the sixtieth automatic message can finish the story', async (t) => {
  const page = await open(t, { html: figure(automaticScene(60)), clock: true })
  await page.evaluate(() => player.seek(106550))
  assert.equal(await packet(page), 'payments>checkout#30')
  await button(page, 'Continue').click()
  await page.clock.runFor(1600)
  assert.equal(await time(page), 108000)
  assert.ok(await button(page, 'Replay').isVisible())
  assert.ok(await page.getByRole('heading', { name: 'Payments to Checkout: Answer 60' }).isVisible())
})

test('a delivery names the message and can be inspected at its arrival', async (t) => {
  const page = await open(t)
  await page.evaluate(() => player.seek(1050))
  const receipts = page.locator('.relay-deliveries button:visible')
  assert.equal(await receipts.count(), 2)
  assert.match(await receipts.first().innerText(), /Pay for order.*Delivered/s)
  assert.match(await receipts.last().innerText(), /Charge \$42.*In transit/s)
  await receipts.first().click()
  assert.equal(await time(page), 700)
})

test('two messages on the same lifelines keep separate arrival marks for the step', async (t) => {
  const input = structuredClone(scene)
  const key = 'checkout>payments#2'
  const ends = { from: 'checkout', to: 'payments' }
  Object.assign(input.edges[1], ends, { id: key })
  input.sequence.items[1].key = key
  Object.assign(input.story.steps[0].timed[1].transfers[0], ends, { key })
  input.focus[0] = { nodes: ['checkout', 'payments'], routes: ['checkout>payments', key], steps: ['charge'] }
  input.transcript[0].events[1] = 'Checkout → Payments · Charge $42 · Delivered'
  for (const { routes } of Object.values(input.layouts)) {
    const y = routes[1].points[0].y
    routes[1] = {
      ...routes[0], key,
      points: routes[0].points.map(({ x }) => ({ x, y })),
      label: { ...routes[0].label, y: y - 10 },
    }
  }
  const page = await open(t, { html: figure(input), clock: true })
  const arrivals = () => page.locator('[data-arrival]:visible').evaluateAll((marks) =>
    marks.map((m) => [m.dataset.arrival, m.cy.baseVal.value]).sort((a, b) => a[1] - b[1]))
  await play(page)
  await page.clock.runFor(800)
  assert.deepEqual(await arrivals(), [['checkout>payments', 144]])
  assert.equal(await packet(page), 'checkout>payments#2')
  await page.clock.runFor(704)
  assert.deepEqual(await arrivals(), [['checkout>payments', 144], ['checkout>payments#2', 194]])
})

test('one two-way message reaches the other end and comes back within 700 ms', async (t) => {
  const input = structuredClone(scene)
  input.edges[0].ends = { from: 'arrow', to: 'arrow' }
  const page = await open(t, { html: figure(input) })
  const positions = await page.evaluate(() => [0, 175, 350, 525, 699].map((ms) => {
    player.seek(ms)
    const dot = figure.querySelector('[data-packet="checkout>payments"]')
    return dot.cx.baseVal.value
  }))
  const [start, out, far, back, end] = positions
  assert.ok(start < 125 && far > 345 && end < 125, positions.join(', '))
  assert.ok(start < out && out < far && far > back && back > end)
  await page.evaluate(() => player.seek(700))
  assert.equal(await packet(page), 'payments>bank')
})

test('a repeated participant name at the foot of the drawing cannot open a view', async (t) => {
  const input = automaticScene(12)
  input.layouts.wide.sequence.repeat = 696
  input.layouts.wide.height = 772
  const page = await open(t, { html: connected(input) })
  const map = page.locator('.relay-map:visible')
  const repeated = map.locator('text').filter({ hasText: /^Payments$/ })
  assert.equal(await repeated.count(), 2)
  const box = await repeated.last().boundingBox()
  await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2)
  assert.equal(await page.evaluate(() => explorer.current()), 'diagram')
  await button(map, 'Explore Payments').click()
  assert.equal(await page.evaluate(() => explorer.current()), 'diagram.payments')
})

test('the automatic slider moves by message with the keyboard and by time with a pointer', async (t) => {
  const page = await open(t, { html: figure(automaticScene(60)) })
  const slider = page.getByRole('slider')
  await slider.press('Home')
  for (const [key, ms] of [
    ['ArrowRight', 1800], ['ArrowUp', 3600], ['ArrowLeft', 1800], ['ArrowDown', 0],
    ['End', 106200], ['Home', 0],
  ]) {
    await slider.press(key)
    assert.equal(await time(page), ms, key)
  }
  assert.ok(await page.getByRole('slider', { name: 'Message', exact: true }).isVisible())
  const box = await slider.boundingBox()
  await page.mouse.move(box.x + 8, box.y + box.height / 2)
  await page.mouse.down()
  await page.mouse.move(box.x + box.width * 0.41, box.y + box.height / 2)
  await page.mouse.up()
  const dragged = await time(page)
  assert.ok(dragged > 40000 && dragged < 50000 && dragged % 1800 !== 0)
})
