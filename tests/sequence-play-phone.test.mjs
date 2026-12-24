/** The same conversation in a narrow article, including the parts outside the current step. */
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { layout } from '@steamfield/relay/layout'
import { value } from './fixtures.mjs'
import { automaticScene } from './sequence-play-fixtures.mjs'
import { button, connected, figure, open } from './sequence-page.mjs'

const phone = (t, options) => open(t, { width: 360, ...options })
const map = (page) => page.locator('.relay-map:visible')
const drawing = (page) => map(page).locator('svg[data-layout]:visible')
const select = (page, step) => page.evaluate((id) => player.select(id), step)
const showAll = (page) => button(page, 'Show all 5 messages')

// Read HTML names only. The drawing retains its SVG names even when they are outside the crop.
const pin = (page, name) => map(page).getByText(name).and(page.locator(':not(svg, svg *)'))
const fits = (page) => page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)
const bounds = (page) => drawing(page).evaluate((svg) => {
  const { y, height } = svg.viewBox.baseVal
  return [y, y + height]
})

test('a phone starts with all five messages, no pinned row and no crop control', async (t) => {
  const page = await phone(t)
  const [start, end] = await bounds(page)
  assert.equal(start, 0)
  assert.ok(end >= 528)
  assert.equal(await pin(page, 'Payments').count(), 0)
  assert.equal(await page.locator('.relay-scope:visible').count(), 0)
  assert.ok(await fits(page))
})

test('the crop follows the published rows and Show all can return to the same step', async (t) => {
  const page = await phone(t)
  await select(page, 'charge')
  // The legend adds 48 px when it shares the SVG with the crop.
  const [top, bottom] = await bounds(page)
  assert.equal(top, 64)
  assert.ok([210, 258].includes(bottom))
  await select(page, 'answer')
  const [next, end] = await bounds(page)
  assert.equal(next, 194)
  assert.ok([528, 576].includes(end))
  assert.ok(await pin(page, 'Checkout').isVisible())
  await showAll(page).click()
  assert.equal(await pin(page, 'Checkout').isVisible(), false)
  const [full, foot] = await bounds(page)
  assert.equal(full, 0)
  assert.ok(foot >= 528)
  await page.locator('.relay-scope').click()
  assert.deepEqual(await bounds(page), [next, end])
  assert.ok(await pin(page, 'Checkout').isVisible())
  assert.equal(await page.evaluate(() => player.snapshot().time), 4600)
})

test('the legend stays visible below the first step when the rest is cropped', async (t) => {
  const page = await phone(t)
  await select(page, 'charge')
  const area = await map(page).boundingBox()
  const svg = await drawing(page).boundingBox()
  for (const label of ['message', 'reply']) {
    const key = await map(page).getByText(label, { exact: true }).boundingBox()
    assert.ok(key.y >= svg.y + 146, label + ' overlaps the first step')
    assert.ok(key.y + key.height <= area.y + area.height, label + ' is clipped')
    assert.ok(key.x >= area.x && key.x + key.width <= area.x + area.width)
  }
})

test('the pinned row shows who is waiting, why, and when that wait ends', async (t) => {
  const page = await phone(t)
  await page.evaluate(() => player.seek(1399))
  assert.equal(await pin(page, 'Waiting').count(), 0)
  await page.evaluate(() => player.seek(1400))
  const name = pin(page, 'Payments')
  assert.ok(await name.isVisible())
  const label = pin(page, 'Waiting')
  const reason = pin(page, 'For the bank’s answer')
  const font = (el) => el.evaluate((node) => getComputedStyle(node).fontSize)
  assert.deepEqual(await Promise.all([name, label, reason].map(font)), ['14px', '13px', '12px'])
  const style = await name.evaluate((el) => {
    const cell = getComputedStyle(el)
    const outline = ['Top', 'Right', 'Bottom', 'Left'].every((side) =>
      parseFloat(cell['border' + side + 'Width']) > 0)
    return [cell.padding, outline, getComputedStyle(el.parentElement).gap]
  })
  assert.deepEqual(style, ['7px 6px 8px', true, '4px'])
  const crop = await drawing(page).boundingBox()
  const names = ['Checkout', 'Payments', 'Card provider']
  const cells = await Promise.all(names.map((s) => pin(page, s).boundingBox()))
  assert.equal(new Set(cells.map((cell) => cell.y)).size, 1)
  assert.ok(cells.every((cell) => cell.y + cell.height <= crop.y))
  await page.evaluate(() => player.seek(3550))
  assert.ok(await reason.isVisible())
  await page.evaluate(() => player.seek(4600))
  assert.ok(await pin(page, 'Done').isVisible())
  assert.equal(await reason.isVisible(), false)
})

test('a pinned participant opens its view and regains keyboard focus on Back', async (t) => {
  const page = await phone(t, { html: connected(), reducedMotion: 'reduce' })
  await select(page, 'charge')
  const target = button(map(page), 'Explore Payments')
  const name = pin(page, 'Payments')
  assert.ok(await name.isVisible())
  const box = await name.boundingBox()
  const open = await target.boundingBox()
  assert.ok(open.y < box.y + box.height && open.y + open.height > box.y)
  assert.ok(open.x < box.x + box.width && open.x + open.width > box.x)
  await target.press('Enter')
  assert.equal(await page.evaluate(() => explorer.current()), 'diagram.payments')
  await button(page, 'Back to Shop').press('Enter')
  assert.ok(await target.evaluate((el) => el === document.activeElement))
  assert.ok(await pin(page, 'For the bank’s answer').isVisible())
  assert.equal(await page.evaluate(() => explorer.player().snapshot().time), 1400)
})

// Only the names change. Place the still with the existing layout entry and move the
// automatic fixture's rows down by the space those extra names take.
async function extraNames(labels) {
  const input = structuredClone(automaticScene(10))
  for (const [i, label] of labels.entries()) {
    const id = 'observer' + i
    input.nodes.push({ ...input.nodes[0], id, label })
    for (const step of input.story.steps) step.checkpoint[id] = step.checkpoint.checkout
  }
  input.edges[1].style = 'dotted'
  const still = { ...input, story: null }
  const wide = value(await layout(still, 1120))
  const compact = structuredClone(value(await layout(still, 328)))
  const shift = compact.routes[0].points[0].y - 106
  compact.sequence.rows = input.layouts.compact.sequence.rows.map(({ step, top, bottom }) =>
    ({ step, top: top + shift, bottom: bottom + shift }))
  return figure({ ...input, layouts: { wide, compact } })
}

test('five participants share two staggered rows without overlapping at 328 px', async (t) => {
  const extra = ['Customers', 'Notifications', 'Warehouse']
  const page = await phone(t, { html: await extraNames(extra) })
  await select(page, 'message-4')
  const cells = []
  for (const name of ['Checkout', 'Payments', ...extra]) {
    const cell = pin(page, name)
    assert.ok(await cell.isVisible(), name)
    const box = await cell.boundingBox()
    assert.ok(box.x >= 16 && box.x + box.width <= 344, name)
    assert.ok(await cell.evaluate((el) => el.scrollWidth <= el.clientWidth), name)
    for (const other of cells)
      assert.ok(box.x >= other.x + other.width || other.x >= box.x + box.width ||
        box.y >= other.y + other.height || other.y >= box.y + box.height, name)
    cells.push(box)
  }
  assert.equal(new Set(cells.map(({ y }) => y)).size, 2)
  assert.equal(new Set(cells.map(({ x }) => x)).size, 5)
})

test('an 80-character name wraps in full in the pinned row', async (t) => {
  const long = 'W'.repeat(80)
  const page = await phone(t, { html: await extraNames([long]) })
  await select(page, 'message-3')
  const name = pin(page, long)
  assert.ok(await name.isVisible())
  assert.ok(await name.evaluate((el) =>
    el.scrollWidth <= el.clientWidth && el.scrollHeight <= el.clientHeight))
  assert.ok(await map(page).evaluate((el) => el.scrollWidth <= el.clientWidth))
  assert.ok(await fits(page))
})

test('seven participants scroll with the messages while the legend stays put', async (t) => {
  const extra = ['Orders', 'Stock', 'Email', 'Packing', 'Shipping']
  const page = await phone(t, { html: await extraNames(extra) })
  await select(page, 'message-3')
  const names = ['Checkout', 'Payments', ...extra].map((s) => pin(page, s))
  for (const name of names) assert.ok(await name.isVisible())
  const boxes = await Promise.all(names.map((name) => name.boundingBox()))
  assert.equal(new Set(boxes.map(({ y }) => y)).size, 1)
  const legend = map(page).getByText('message', { exact: true })
  const x = async (el) => (await el.boundingBox()).x
  const before = [await x(drawing(page)), await x(legend)]
  const delta = await map(page).evaluate((el) => {
    const start = el.scrollLeft
    el.scrollLeft = el.scrollWidth
    return el.scrollLeft - start
  })
  assert.ok(delta > 300)
  await page.waitForFunction(() => {
    const area = document.querySelector('.relay-map')
    return area.scrollLeft + area.clientWidth >= area.scrollWidth
  })
  assert.equal(await x(drawing(page)), before[0] - delta)
  assert.equal(await x(legend), before[1])
  assert.equal(await x(names[6]), boxes[6].x - delta)
  assert.ok(await x(names[6]) < 344)
  assert.ok(await fits(page))
})

test('crossing 480 px while playing preserves the second delivery in progress', async (t) => {
  const page = await phone(t, { width: 512, clock: true })
  await page.getByRole('button', { name: /^Play( from start)?$/ }).click()
  await page.clock.runFor(1056)
  const time = () => page.evaluate(() => player.snapshot().time)
  let previous = await time()
  assert.equal((await bounds(page))[0], 0)
  for (const width of [511, 512]) {
    await page.setViewportSize({ width, height: 700 })
    await page.evaluate(() => new Promise((done) => {
      const observer = new ResizeObserver(() => {
        observer.disconnect()
        done()
      })
      observer.observe(figure)
    }))
    await page.clock.runFor(64)
    const current = await time()
    assert.ok(current > previous && current < 1400)
    previous = current
    assert.equal(await map(page).locator('[data-packet]').getAttribute('data-packet'), 'payments>bank')
    assert.equal((await bounds(page))[0], width === 511 ? 64 : 0)
    assert.equal(await pin(page, 'Payments').isVisible(), width === 511)
  }
})

test('at 200% zoom the controls and names still fit the half-width viewport', async (t) => {
  const page = await open(t, { width: 720 })
  await select(page, 'charge')
  await page.setViewportSize({ width: 360, height: 450 })
  await page.locator('.relay-scope').waitFor()
  assert.ok(await showAll(page).isVisible())
  for (const el of [button(page, 'Next step'), showAll(page), pin(page, 'Card provider')]) {
    const box = await el.boundingBox()
    assert.ok(box.x >= 0 && box.x + box.width <= 360)
  }
  assert.ok(await fits(page))
  await button(page, 'Next step').click()
  await page.waitForFunction(() => player.snapshot().time === 4600)
  assert.equal((await bounds(page))[0], 194)
})

test('with room beside the drawing a theme change keeps the full map and the paused delivery', async (t) => {
  const page = await open(t)
  await page.evaluate(() => player.seek(3550))
  await page.emulateMedia({ colorScheme: 'dark' })
  const [top, bottom] = await bounds(page)
  assert.equal(top, 0)
  assert.ok(bottom >= 582)
  assert.equal(await pin(page, 'Payments').count(), 0)
  assert.equal(await page.locator('.relay-scope:visible').count(), 0)
  assert.equal(await map(page).locator('[data-packet]').getAttribute('data-packet'), 'bank>payments')
  assert.equal(await page.evaluate(() => player.snapshot().time), 3550)
})
