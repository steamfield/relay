/** Details of a playing state diagram that the approved drawings don't show. */
import assert from 'node:assert/strict'
import { after, before, test } from 'node:test'
import { chromium } from 'playwright-core'
import { compile } from '@steamfield/relay'
import { frameAt, outcome } from '@steamfield/relay/story'
import { drawing } from '../dist/render/drawing.js'
import { allPrints } from '../dist/render/prints/all.js'
import { types } from '../dist/render/svg.js'
import { value } from './fixtures.mjs'
import { button, figure, open } from './sequence-page.mjs'
import { scene as simple } from './state-fixtures.mjs'
import { scene, steps, storyOf } from './state-play-fixtures.mjs'

let browser, page
before(async () => {
  browser = await chromium.launch()
  page = await browser.newPage()
})
after(() => browser?.close())

async function show(moment, { input = scene, layout = 'wide', mode = 'light', prefix } = {}) {
  const frame = value(typeof moment === 'number' ? frameAt(input, moment) : outcome(input, moment))
  await page.setContent('<!doctype html><body style="margin:0">' + drawing(types, allPrints, input, frame, layout, mode, prefix))
}
const said = (words) => page.getByText(words, { exact: true })

/** Shipping without a start, so nothing in it can say where the order is until someone sends it on. */
function noStart(...phases) {
  const input = structuredClone(simple)
  const start = 'start of Shipping'
  const door = { ...input.nodes.find((n) => n.id === 'packing'), id: 'door', label: 'Door' }
  input.nodes = [...input.nodes.filter((n) => n.id !== start), door]
  input.groups[0].nodes = ['packing', 'door']
  input.edges = [
    ...input.edges.filter((e) => e.from !== start),
    { ...input.edges[0], id: 'packing>door', from: 'packing', to: 'door' },
  ]
  for (const layout of Object.values(input.layouts)) {
    const packing = layout.boxes.find((b) => b.id === 'packing')
    layout.boxes = [
      ...layout.boxes.filter((b) => b.id !== start), { ...packing, id: 'door', y: packing.y + 200, lines: ['Door'] },
    ]
    const x = packing.x + 20
    layout.routes = [
      ...layout.routes.filter((r) => !r.key.startsWith(start)),
      { key: 'packing>door', points: [{ x, y: packing.y + 52 }, { x, y: packing.y + 200 }], distances: [0, 148], label: null },
    ]
  }
  input.story = storyOf(input, [{ id: 'move', phases }])
  return input
}

test('the heading of a composite state says nothing while something moves between two states in it', async () => {
  const input = noStart(['packing>door'])
  await show(350, { input })
  assert.equal(await page.locator('[data-group="Shipping"] rect[stroke-width="1.75"]').count(), 1)
  assert.equal(await said('Now').count(), 0)
  await show('move', { input })
  assert.equal(await page.locator('[data-node="door"]').getByText('Now').count(), 1)
})

test('Now takes the lettering of a state with a color of its own, where blue could be hard to read', async () => {
  const input = structuredClone(scene)
  input.nodes[0].paint = {
    fill: { light: '#123abc', dark: '#123abc' }, text: { light: '#fefefe', dark: '#fefefe' },
  }
  await show('place', { input })
  assert.equal(await said('Now').getAttribute('fill'), '#fefefe')
})

const played = async (graph, ...commands) => value(await compile(
  ['stateDiagram-v2', graph, '%%@relay 1', '%%@step go "Go"', ...commands].join('\n'),
))

for (const [name, style, ink] of [
  ['dark lettering that was fine at rest', 'fill:#121816,color:#ffffff', '#ffffff'],
  ['no lettering of its own', 'fill:#121816', '#ffffff'],
])
  test('a current state on its own color can be read with ' + name, async () => {
    const input = await played('A --> B\nstyle B ' + style, '%%@send A -> B')
    await show('go', { input })
    const state = page.locator('[data-node="B"]')
    assert.deepEqual(await state.locator('text').evaluateAll((words) => words.map((w) => w.getAttribute('fill'))), [ink, ink])
    assert.equal(await state.locator('.face').getAttribute('fill'), style.slice(5, 12))
  })

/** The position of each arrowhead and starting dot of one link. */
const ends = (key) => page.locator(`[data-terminal="${key}"]`).evaluate((group) => ({
  arrow: group.querySelector('path').getAttribute('transform'),
  dots: group.querySelectorAll('circle').length,
}))

test('an arrow into the right of a current state stops at the blue behind it and can be seen', async () => {
  const input = structuredClone(scene)
  const back = 'sent>due'
  input.edges.push({ ...input.edges.find((e) => e.id === 'due>sent'), id: back, from: 'sent', to: 'due' })
  input.layouts.wide.routes.push({
    key: back, points: [{ x: 848, y: 236 }, { x: 788, y: 236 }], distances: [0, 60], label: null,
  })
  await show('place', { input })
  assert.deepEqual(await ends(back), { arrow: 'translate(788 236) rotate(180)', dots: 1 })
  await show('ship', { input })
  assert.deepEqual(await ends(back), { arrow: 'translate(794 236) rotate(180)', dots: 1 })
})

test('a link has no starting dot at a mark or on the blue behind a current state', async () => {
  await show('ship')
  assert.equal((await ends('due>sent')).dots, 0)
  assert.equal((await ends('start of Shipping 2>due')).dots, 0)
  assert.equal((await ends('charging>meet')).dots, 1)
})

for (const [layout, [x, y, w, h]] of [['compact', [47, 314, 150, 6]], ['wide', [645, 98, 6, 140]]])
  test(layout + ' has room for what a join says when nothing else reaches as far', async () => {
    const input = structuredClone(scene)
    const { [layout]: geometry } = input.layouts
    const narrow = new Set(['charging', 'packing', 'meet'])
    input.groups = geometry.groups = []
    input.nodes = input.nodes.filter((n) => narrow.has(n.id))
    input.edges = input.edges.filter((e) => narrow.has(e.from) && narrow.has(e.to))
    geometry.boxes = geometry.boxes.filter((b) => narrow.has(b.id))
    geometry.routes = []
    Object.assign(geometry.boxes.find((b) => b.id === 'meet'), { x, y, w, h })
    input.story = storyOf(input, [{ id: 'pack', phases: [['packing>meet']] }])
    await show('pack', { input, layout, prefix: 'order' })
    const words = await said('1 of 2 here').boundingBox()
    const svg = await page.locator('svg').boundingBox()
    assert.ok(words.x + words.width <= svg.x + svg.width, `${words.x + words.width} past ${svg.width}`)
  })

const map = (page) => page.locator('.relay-map svg')
const heightOf = (locator) => locator.evaluate((el) => el.getBoundingClientRect().height)

test('the list of moves uses the words of the text version and doesn’t speak of deliveries', async (t) => {
  const page = await open(t, { html: figure(scene) })
  await page.evaluate(() => player.select('ship'))
  assert.deepEqual(await page.locator('.relay-deliveries button').allInnerTexts(), [
    'Charging → waits for all of them', 'Charging and Packing → Shipping',
    'Start of Shipping → On its way', 'Start of Shipping → Invoice due',
  ])
  for (const title of await page.locator('.relay-deliveries button').evaluateAll((moves) => moves.map((m) => m.title)))
    assert.match(title, /^Show this move at \d+\.\d\d s$/)
})

test('the controls keep their height when the order is between two states', async (t) => {
  const page = await open(t, { html: figure(scene) })
  await page.evaluate(() => player.seek(9600))
  const settled = await heightOf(page.locator('.relay-controls'))
  await page.evaluate(() => player.seek(8400))
  assert.equal(await page.locator('.relay-controls').getByText(/^Now:/).count(), 0)
  assert.equal(await heightOf(page.locator('.relay-controls')), settled)
})

test('a phone keeps the whole outline of a composite state that is entered', async (t) => {
  const page = await open(t, { html: figure(scene), width: 360 })
  await page.evaluate(() => player.select('ship'))
  const [, top, , height] = (await map(page).getAttribute('viewBox')).split(' ').map(Number)
  assert.ok(top <= 356 && top + height >= 846, [top, height].join())
})

test('a phone shows a small diagram whole, with no button to show all of it', async (t) => {
  const input = structuredClone(simple)
  input.story = storyOf(input, [{ id: 'place', phases: [['start of diagram>placed']] }])
  input.focus = [{ nodes: ['placed', 'start of diagram'], routes: ['start of diagram>placed'], steps: ['place'] }]
  input.transcript = [{ id: 'place', caption: 'place', events: ['Start → Placed'], outcome: 'Now: Placed' }]
  const page = await open(t, { html: figure(input), width: 360 })
  await page.evaluate(() => player.select('place'))
  assert.equal(await page.getByRole('button', { name: /^Show all/ }).count(), 0)
  assert.ok(await map(page).getByText('Refunded').isVisible())
})

test('a phone keeps the current states in sight on a step where nothing moves', async (t) => {
  const input = structuredClone(scene)
  const caption = 'Nothing happens for a day'
  const { start } = input.story.steps[3]
  const nothing = { depart: start, arrive: start, transfers: [], writes: [] }
  Object.assign(input.story.steps[3], { id: 'wait', caption, timed: [nothing], settleAt: start })
  input.focus[3] = { nodes: ['delivered'], routes: [], steps: ['wait'] }
  input.transcript[3] = { id: 'wait', caption, events: [], outcome: 'Now: On its way and Invoice due' }
  const page = await open(t, { html: figure(input), width: 360 })
  await page.evaluate(() => player.select('wait'))
  const [, top] = (await map(page).getAttribute('viewBox')).split(' ').map(Number)
  // The heading of Shipping starts at 362.
  assert.ok(top <= 362, String(top))
  assert.equal(await map(page).locator('[data-node="due"]').evaluate((el) => getComputedStyle(el).opacity), '1')
  assert.ok(await button(page, 'Show all 9 states').isVisible())
})

test('a phone keeps what a join says under a bar that stands', async (t) => {
  const input = structuredClone(scene)
  const { boxes, routes } = input.layouts.compact
  Object.assign(boxes.find((b) => b.id === 'meet'), { x: 290, y: 238, w: 6, h: 102 })
  const place = (key, ...corners) => Object.assign(routes.find((r) => r.key === key), {
    points: corners.map(([x, y]) => ({ x, y })),
    distances: corners.map((_, i) => corners.slice(1, i + 1).reduce((sum, [x, y], j) =>
      sum + Math.abs(x - corners[j][0]) + Math.abs(y - corners[j][1]), 0)),
  })
  place('charging>meet', [69, 286], [69, 300], [290, 300])
  place('packing>meet', [276, 260], [290, 260])
  place('meet>Shipping', [293, 340], [293, 348], [150, 348], [150, 356])
  const page = await open(t, { html: figure(input), width: 360 })
  await page.evaluate(() => player.select('prepare'))
  const words = await map(page).getByText('1 of 2 here').boundingBox()
  const drawing = await map(page).boundingBox()
  assert.ok(words.y + words.height <= drawing.y + drawing.height)
})

test('with reduced motion, the heading of a composite state is silent whenever the words under the caption are', async (t) => {
  const input = await played('state Busy {\na --> b\nb --> c\n}\nPlaced --> Busy', '%%@send a -> b', '%%@then', '%%@send b -> c')
  const page = await open(t, { html: figure(input), width: 360, reducedMotion: 'reduce' })
  await page.evaluate(() => player.seek(700))
  assert.equal(await page.locator('.relay-controls').getByText(/^Now:/).count(), 0)
  assert.equal(await map(page).getByText('Now', { exact: true }).count(), 0)
})

test('a phone crops a tall diagram to its step even when the wide drawing is narrow enough to fit', async (t) => {
  const input = await played('direction TB\nA --> B\nB --> C\nC --> D\nD --> E\nE --> F\nF --> G\nG --> H', '%%@send A -> B')
  const page = await open(t, { html: figure(input), width: 360 })
  await page.evaluate(() => player.select('go'))
  assert.ok(await button(page, 'Show all 8 states').isVisible())
  assert.ok(await heightOf(map(page)) <= 440)
})

test('the map stays where it is while a state with a long name is current for part of a step', async (t) => {
  const name = 'Waiting for the customer to answer the letter that the shop sent them last week'
  const input = await played(
    `state both <<fork>>\nA --> both\nboth --> B\nboth --> C\nC : ${name}\nB --> D\nC --> E`,
    '%%@send A -> both', '%%@then', '%%@send B -> D', '%%@then', '%%@send C -> E',
  )
  const page = await open(t, { html: figure(input), width: 360 })
  const tops = []
  for (const time of [350, 1400, 1750, 2100, 2450, 2800]) {
    await page.evaluate((ms) => player.seek(ms), time)
    tops.push(await map(page).evaluate((el) => el.getBoundingClientRect().top + scrollY))
  }
  assert.deepEqual(new Set(tops).size, 1, tops.join())
})
