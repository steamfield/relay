/** An article with an order the reader can play, step through or read as a still. */
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { button, figure, open } from './sequence-page.mjs'
import { scene as sequence } from './sequence-play-fixtures.mjs'
import { scene, storyOf } from './state-play-fixtures.mjs'
import { scene as still } from './state-regions-fixtures.mjs'

const article = (t, { html = figure(scene), ...options } = {}) => open(t, { html, ...options })
const map = (page) => page.locator('.relay-map:visible svg[data-layout]:visible')
const current = (page) => map(page).getByText('Now', { exact: true }).evaluateAll((words) =>
  words.map((w) => w.closest('[data-node]')?.dataset.node ?? w.closest('[data-group]')?.dataset.group).sort())
const join = (page) => map(page).getByText('1 of 2 here', { exact: true })
const select = (page, step) => page.evaluate((id) => player.select(id), step)
const packets = (page) => map(page).locator('[data-packet]').evaluateAll((dots) =>
  dots.map((d) => d.dataset.packet).sort())
const words = (page) => page.locator('.relay-controls').getByText(/^Now:/)
const shipping = 'Now: On its way and Invoice due'

function poster(time) {
  return figure({ ...scene, story: { ...scene.story, poster: time } })
}

test('playing from the preview follows the fork, the waiting join and both starts in Shipping', async (t) => {
  const page = await article(t, { clock: true })
  await button(page, 'Play from start').click()
  await page.clock.runFor(350)
  assert.deepEqual(await packets(page), ['start of diagram>placed'])
  assert.deepEqual(await current(page), [])
  await page.clock.runFor(4650)
  assert.deepEqual(await packets(page), ['split>charging', 'split>packing'])
  await page.clock.runFor(1500)
  assert.deepEqual(await current(page), ['charging'])
  assert.ok(await join(page).isVisible())
  await page.clock.runFor(2700)
  assert.deepEqual(await packets(page), ['start of Shipping 1>moving', 'start of Shipping 2>due'])
  await page.clock.runFor(800)
  assert.deepEqual(await current(page), ['due', 'moving'])
  const caption = page.getByRole('heading', { name: 'The parcel leaves, and the invoice is due' })
  assert.ok(await caption.isVisible())
  assert.ok(await page.locator('.relay-controls').getByText(shipping, { exact: true }).isVisible())
  assert.equal(await join(page).count(), 0)
})

test('Previous step plays back to the waiting join from the two regions', async (t) => {
  const page = await article(t, { html: poster(9600), clock: true })
  assert.deepEqual(await current(page), ['due', 'moving'])
  await button(page, 'Previous step').press('Enter')
  await page.clock.runFor(3300)
  assert.deepEqual(await current(page), ['charging'])
  assert.ok(await join(page).isVisible())
})

test('dragging back from Shipping to the last send into the join restores the other branch', async (t) => {
  const page = await article(t)
  await select(page, 'ship')
  const link = page.locator('.relay-link').nth(1)
  const { x, width, y, height } = await link.boundingBox()
  await page.mouse.move(x + width * 0.5, y + height / 2)
  await page.mouse.down()
  await page.mouse.move(x + width * 0.875, y + height / 2)
  await page.mouse.up()
  assert.deepEqual(await packets(page), ['packing>meet'])
  assert.deepEqual(await current(page), ['charging'])
  assert.equal(await join(page).count(), 0)
})

test('the keyboard slider clears the current state on departure and restores it on arrival', async (t) => {
  const page = await article(t, { width: 360 })
  const slider = page.getByRole('slider')
  await slider.press('ArrowLeft')
  assert.deepEqual(await current(page), [])
  assert.equal(await words(page).count(), 0)
  await slider.press('ArrowRight')
  assert.deepEqual(await current(page), ['placed'])
  assert.equal(await words(page).innerText(), 'Now: Placed')
})

test('the words under the caption follow the order even between arrivals', async (t) => {
  const page = await article(t, { width: 360 })
  for (const [time, expected] of [
    [6000, 'Now: Charging'],
    [7700, 'Now: 1 of 2 here'],
    [9600, shipping],
    [13200, 'Now: finished'],
  ]) {
    await page.evaluate((ms) => player.seek(ms), time)
    assert.ok(await words(page).isVisible(), expected)
    assert.equal(await words(page).innerText(), expected)
  }
})

test('reduced motion goes straight to the two current states with the keyboard', async (t) => {
  const page = await article(t, { width: 360, reducedMotion: 'reduce' })
  await button(page, 'Ship').press('Space')
  assert.deepEqual(await current(page), ['due', 'moving'])
  assert.deepEqual(await packets(page), [])
  assert.equal(await words(page).innerText(), shipping)
  assert.ok(await page.locator('.relay-transcript').getByText(shipping, { exact: true }).isVisible())
})

test('without scripts the first step is the preview and the text version reaches the end', async (t) => {
  const page = await article(t, { scripts: false, width: 360 })
  assert.deepEqual(await current(page), ['placed'])
  assert.match(await page.locator('.relay-preview').innerText(), /The order comes in\s+Now: Placed/)
  const transcript = page.locator('.relay-transcript')
  assert.ok(await transcript.isVisible())
  assert.deepEqual(await transcript.getByText(/^Now:/).allTextContents(), [
    'Now: Placed', 'Now: Charging', shipping, 'Now: finished',
  ])
})

test('printing while the order is finished shows the chosen poster with both regions current', async (t) => {
  const page = await article(t, { html: poster(9600) })
  await select(page, 'deliver')
  assert.deepEqual(await current(page), [])
  await page.emulateMedia({ media: 'print' })
  const preview = page.locator('.relay-preview:visible')
  await preview.waitFor()
  assert.match(await preview.innerText(), /The parcel leaves, and the invoice is due/)
  assert.ok(await preview.getByText(shipping, { exact: true }).isVisible())
  assert.deepEqual(await current(page), ['due', 'moving'])
})

const bounds = (page) => map(page).evaluate((svg) => {
  const { y, height } = svg.viewBox.baseVal
  return [y, y + height]
})

test('a phone crops to the step with its notes and Show all restores the whole map', async (t) => {
  const page = await article(t, { width: 360 })
  await select(page, 'prepare')
  const [top, end] = await bounds(page)
  assert.ok(top <= 28 && end >= 320 && end < 452, [top, end].join(', '))
  const note = map(page).getByText('Can still be', { exact: true })
  assert.ok(await note.isVisible())
  assert.ok(await join(page).isVisible())
  await page.getByRole('button', { name: /^Show all\b/i }).click()
  const [first, last] = await bounds(page)
  assert.equal(first, 0)
  assert.ok(last >= 996)
  assert.deepEqual(await current(page), ['charging'])
  assert.ok(await join(page).isVisible())
})

/** Only the parcel changes state. The other region stays where it was. */
function atDoor() {
  const input = structuredClone(scene)
  const step = input.story.steps[3]
  step.timed = [step.timed[0]]
  step.timed[0].transfers = [step.timed[0].transfers[0]]
  step.caption = 'The parcel reaches the door'
  step.settleAt = 11800
  step.end = input.story.total = 14300
  input.focus[3] = { nodes: ['moving', 'door', 'due'], routes: ['moving>door'], steps: ['deliver'] }
  input.transcript[3] = {
    id: 'deliver', caption: step.caption, events: ['On its way → At the door'],
    outcome: 'Now: At the door and Invoice due',
  }
  return input
}

test('a step inside Shipping keeps its heading and the unchanged region in the phone crop', async (t) => {
  const page = await article(t, { width: 360, html: figure(atDoor()) })
  await select(page, 'deliver')
  const [top, end] = await bounds(page)
  assert.ok(top > 98 && top <= 362 && end >= 730, [top, end].join(', '))
  assert.deepEqual(await current(page), ['door', 'due'])
  const drawing = map(page)
  for (const label of ['Shipping', 'At the door', 'Invoice due']) {
    const node = drawing.getByText(label, { exact: true })
    assert.ok(await node.evaluate((el) => {
      for (let parent = el; parent; parent = parent.parentElement)
        if (getComputedStyle(parent).opacity !== '1') return false
      return el.checkVisibility({ visibilityProperty: true })
    }), label)
  }
})

/** The fork also starts a review. Reuse the box on the third branch and give it a link from the fork. */
function threeStates() {
  const input = structuredClone(scene)
  const key = 'split>refunded'
  input.nodes.find((n) => n.id === 'refunded').label = 'Review'
  input.edges.push({ ...input.edges.find((e) => e.id === 'split>packing'), id: key, to: 'refunded' })
  const { wide, compact } = input.layouts
  for (const layout of [wide, compact]) layout.boxes.find((b) => b.id === 'refunded').lines = ['Review']
  wide.routes.push({
    key, points: [{ x: 312, y: 238 }, { x: 312, y: 366 }, { x: 297, y: 366 }],
    distances: [0, 128, 143], label: null,
  })
  compact.routes.push({
    key, points: [{ x: 209, y: 204 }, { x: 209, y: 168 }], distances: [0, 36], label: null,
  })
  const phases = [['placed>check'], ['check>split'], ['+split>charging', '+split>packing', '+' + key]]
  input.story = storyOf(input, [{ id: 'prepare', phases }], { prepare: 'Start three jobs' })
  input.focus = [{
    nodes: ['placed', 'charging', 'packing', 'refunded', 'check', 'split', 'note 1'],
    routes: ['check>split', 'placed>check', 'split>charging', 'split>packing', key], steps: ['prepare'],
  }]
  input.transcript = [{
    id: 'prepare', caption: 'Start three jobs', outcome: 'Now: Charging, Packing and Review',
    events: [...scene.transcript[1].events.slice(0, 4), 'Placed → Review'],
  }]
  return input
}

test('three current states and their summary fit the 328 px column', async (t) => {
  const page = await article(t, { width: 360, html: figure(threeStates()) })
  assert.deepEqual(await current(page), ['charging', 'packing', 'refunded'])
  assert.equal(await words(page).innerText(), 'Now: Charging, Packing and Review')
  assert.ok(await words(page).isVisible())
  assert.ok(await words(page).evaluate((el) => el.scrollWidth <= el.clientWidth))
  const area = await map(page).boundingBox()
  const labels = await map(page).getByText('Now', { exact: true }).all()
  for (const label of labels) {
    const box = await label.boundingBox()
    assert.ok(box.x >= 16 && box.x + box.width <= 344)
    assert.ok(box.y >= area.y && box.y + box.height <= area.y + area.height)
  }
  assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth))
})

/** Intercept just the split entries after the common bundle loads, before calling loadPlayers. */
async function load(t, html, missing) {
  const page = await open(t, { html, load: false, mount: false })
  const requests = []
  await page.route(/\/(state|sequence)-\w+\.js$/, (route) => {
    const type = new URL(route.request().url()).pathname.split('-')[0].slice(1)
    requests.push(type)
    return type === missing ? route.abort() : route.fallback()
  })
  const result = await page.evaluate(() => relay.loadPlayers(document.body))
  return { page, requests, result }
}

test('a state diagram without steps needs no extra player file', async (t) => {
  const { requests, result } = await load(t, figure(still))
  assert.ok(result.ok)
  assert.deepEqual(requests, [])
})

test('two state stories share a single download without loading the sequence player', async (t) => {
  const { requests, result } = await load(t, figure(scene) + figure(scene, 'other'))
  assert.ok(result.ok)
  assert.deepEqual(requests, ['state'])
})

for (const missing of [undefined, 'sequence', 'state']) {
  const title = missing ? 'a missing ' + missing + ' file leaves the other story playable' :
    'a state and a sequence play independently on the same page'
  test(title, async (t) => {
    const html = figure(scene, 'order') + figure(sequence, 'card')
    const { page, requests, result } = await load(t, html, missing)
    const codes = await page.evaluate(() => [...document.querySelectorAll('figure')].map((el) => {
      const mounted = relay.mount(el)
      if (!mounted.ok) throw new Error(JSON.stringify(mounted.diagnostics))
      const seek = mounted.value.seek(350)
      return seek.ok ? 'ok' : seek.diagnostics[0].code
    }))
    const order = page.locator('#order')
    const card = page.locator('#card')
    if (missing !== 'sequence') assert.deepEqual(await packets(card), ['checkout>payments'])
    if (missing !== 'state') assert.deepEqual(await packets(order), ['start of diagram>placed'])
    assert.deepEqual(requests.sort(), ['sequence', 'state'])
    if (!missing) {
      assert.ok(result.ok)
      assert.deepEqual(codes, ['ok', 'ok'])
      return
    }
    assert.deepEqual(codes, missing === 'state' ? ['E_UNSUPPORTED', 'ok'] : ['ok', 'E_UNSUPPORTED'])
    const fallback = missing === 'state' ? order : card
    assert.ok(await fallback.locator('.relay-transcript').isVisible())
    assert.equal(await fallback.locator('.relay-controls').count(), 0)
    if (missing === 'state') {
      assert.deepEqual(await current(order), ['placed'])
      assert.match(await order.locator('.relay-preview').innerText(), /Now: Placed/)
    }
    assert.deepEqual(result.diagnostics.map((d) => d.code), ['E_RUNTIME'])
    assert.match(result.diagnostics[0].message, new RegExp(missing, 'i'))
  })
}
