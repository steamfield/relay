/** A reader on a phone can use the plan before any script loads. */
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { after, before, test } from 'node:test'
import { build } from 'esbuild'
import { chromium } from 'playwright-core'
import { renderFigure, renderSvg } from '@steamfield/relay/render'
import { value } from './fixtures.mjs'
import { longPlan } from './gantt-fixtures.mjs'

const css = readFileSync(new URL(import.meta.resolve('@steamfield/relay/figure.css')), 'utf8')
let browser
before(async () => {
  browser = await chromium.launch()
})
after(() => browser?.close())

// Even figure() and still() validate the scene. Use the public entries for the real wrapper,
// width selection, print rules and player, which sectioned() alone can't exercise.
const figure = (scene, instanceId = 'shop') => value(renderFigure(scene, { instanceId }))
async function phone(t, html = figure(longPlan.scene), javaScriptEnabled = false) {
  const page = await browser.newPage({ viewport: { width: 360, height: 800 }, javaScriptEnabled })
  t.after(() => page.close())
  page.setDefaultTimeout(5000)
  await page.setContent('<!doctype html><style>body{margin:16px}' + css + '</style>' + html)
  return page
}

const open = (page) => page.locator('details').evaluateAll((sections) => sections.map((s) => s.open))
const focused = (page) => page.locator('summary:focus').allTextContents()

test('the phone opens both sections under way, with the counts and dates available to a screen reader', async (t) => {
  const page = await phone(t)
  assert.deepEqual(await open(page), [false, true, true, false, false])
  const summaries = page.locator('summary')
  assert.deepEqual(await summaries.locator('span').allTextContents(), [
    'Getting ready, 5 tasks, all done, 4 January to 22 February',
    'Payments, 6 tasks, 1 March to 28 June',
    'Orders and delivery, 6 tasks, 1 March to 16 July',
    'Warehouse, 4 tasks, 3 May to 30 July',
    'Launch, 5 tasks, 19 July to 21 September',
  ])
  assert.equal(await page.locator('[data-layout=compact] svg:not([aria-hidden=true])').count(), 0)
  assert.equal(await page.locator('details [data-node]:visible').count(), 12)
  assert.equal(await page.locator('details [data-node]').count(), 26)
  const words = summaries.first().locator('text:visible')
  assert.deepEqual(await words.allTextContents(), ['Getting ready', '5 tasks, all done, 4 January to 22 February'])
  assert.deepEqual(await summaries.nth(1).locator('text:visible').allTextContents(), ['Payments'])
  const closedBar = summaries.first().locator('svg *').evaluateAll((elements) =>
    elements.some((e) => {
      const { width, height } = e.getBoundingClientRect()
      return width === 52 && height === 18 && getComputedStyle(e).fill !== 'none'
    }))
  assert.ok(await closedBar, 'the folded section still shows its span as a bar')
})

test('nothing under way leaves every section closed, including sections with unfinished work', async (t) => {
  const scene = structuredClone(longPlan.scene)
  for (const task of scene.plan.tasks) if (task.status === 'active') delete task.status
  for (const section of scene.layouts.compact.plan.sections) {
    section.open = false
    if (section.closed.status === 'active') delete section.closed.status
  }
  for (const row of scene.layouts.compact.plan.rows) {
    row.when.lines = row.when.lines.map((line) => line.replace(', under way', ''))
  }
  const page = await phone(t, figure(scene))
  assert.deepEqual(await open(page), [false, false, false, false, false])
  assert.equal(await page.locator('details [data-node]:visible').count(), 0)
})

test('Tab skips a closed task link, Enter opens its section and Space folds it again', async (t) => {
  const scene = structuredClone(longPlan.scene)
  scene.nodes[0].href = 'https://example.org/interviews'
  const page = await phone(t, figure(scene))
  const link = page.locator('details [data-node=interviews] a, details a:has([data-node=interviews])')
  assert.equal(await link.count(), 1)
  await page.keyboard.press('Tab')
  await page.keyboard.press('Tab')
  assert.match((await focused(page))[0], /Getting ready/)
  await page.keyboard.press('Tab')
  assert.match((await focused(page))[0], /Payments/)
  await page.keyboard.press('Shift+Tab')
  await page.keyboard.press('Enter')
  assert.equal(await link.isVisible(), true)
  assert.deepEqual(await open(page), [true, true, true, false, false])
  await page.keyboard.press('Space')
  assert.equal(await link.isVisible(), false)
  await page.keyboard.press('Tab')
  assert.match((await focused(page))[0], /Payments/)
})

test('a section is outlined on all four sides, open or closed, even without focus', async (t) => {
  const page = await phone(t)
  const first = page.locator('details').first()
  const outline = () => first.evaluate((section) => {
    const style = getComputedStyle(section)
    const painted = (edge) => parseFloat(style[edge + 'Width']) > 0 &&
      !['none', 'hidden'].includes(style[edge + 'Style']) && style[edge + 'Color'] !== 'rgba(0, 0, 0, 0)'
    return painted('outline') || ['Top', 'Right', 'Bottom', 'Left'].every((side) => painted('border' + side))
  })
  assert.ok(await outline(), 'closed')
  await first.locator('summary').click()
  await page.getByRole('region').focus()
  assert.equal(await first.locator('[data-node=interviews]').isVisible(), true)
  assert.ok(await outline(), 'open')
})

test('keyboard focus changes the ring around the whole open section', async (t) => {
  const page = await phone(t)
  const payments = page.locator('details').nth(1)
  const ring = () => payments.evaluate((element) => {
    const style = getComputedStyle(element)
    return [style.outline, style.boxShadow, style.border]
  })
  const resting = await ring()
  await page.locator('summary').first().press('Tab')
  assert.match((await focused(page))[0], /Payments/)
  assert.notDeepEqual(await ring(), resting)
})

// The locked long mock has a downward tip when closed and an upward tip when open.
test('the chevron changes direction when the reader opens the section', async (t) => {
  const page = await phone(t)
  const summary = page.locator('summary').first()
  const tip = () => summary.locator('svg:visible path, svg:visible polyline').evaluateAll((paths) => {
    const arrow = paths.find((path) => {
      const box = path.getBoundingClientRect()
      return box.x > 260 && box.width > 0 && box.width < 24 && box.height > 0 && box.height < 24
    })
    if (!arrow) return 'missing'
    const at = (fraction) => arrow.getPointAtLength(arrow.getTotalLength() * fraction)
      .matrixTransform(arrow.getScreenCTM())
    return Math.sign(at(0.5).y - (at(0).y + at(1).y) / 2)
  })
  assert.equal(await tip(), 1)
  await summary.press('Enter')
  assert.equal(await tip(), -1)
})

test('two plans keep distinct drawing IDs and print every task once, including folded tasks', async (t) => {
  const page = await phone(t, figure(longPlan.scene) + figure(longPlan.scene, 'other'))
  const ids = await page.locator('[id]').evaluateAll((elements) => elements.map((e) => e.id))
  assert.equal(new Set(ids).size, ids.length)
  for (const id of ['shop:wide', 'shop:compact', 'other:wide', 'other:compact']) assert.ok(ids.includes(id))
  assert.equal(await page.locator('[data-node=interviews]:visible').count(), 0)
  await page.emulateMedia({ media: 'print' })
  assert.equal(await page.locator('details:visible').count(), 0)
  for (const id of ['shop', 'other']) {
    const tasks = page.locator('#' + id + ' [data-node]:visible')
    assert.deepEqual(await tasks.evaluateAll((nodes) => nodes.map((n) => n.dataset.node)),
      longPlan.view.nodes.map((node) => node.id))
  }
})

// Keep the first two whole sections and either one or two tasks in Orders and delivery.
function firstTasks(count) {
  const scene = structuredClone(longPlan.scene)
  scene.nodes.length = scene.plan.tasks.length = count
  scene.groups.length = 3
  scene.groups[2].nodes.length = count - 11
  const ids = new Set(scene.nodes.map((n) => n.id))
  scene.edges = scene.edges.filter((e) => ids.has(e.from) && ids.has(e.to))
  for (const layout of Object.values(scene.layouts)) {
    layout.boxes.length = layout.plan.rows.length = count
    layout.groups.length = 3
  }
  const { plan } = scene.layouts.compact
  if (count === 12) delete plan.sections
  else {
    plan.sections.length = 3
    plan.sections[2].bottom = 2758
    const { closed } = plan.sections[2]
    closed.when.lines = ['2 tasks, 1 March to 7 May']
    closed.bar.w = 72
  }
  return scene
}

for (const count of [12, 13]) {
  test(count + ' tasks on a phone ' + (count === 12 ? 'stay in one drawing' : 'open by section'), async (t) => {
    const page = await phone(t, figure(firstTasks(count)))
    assert.equal(await page.locator('details:visible').count(), count === 12 ? 0 : 3)
    assert.equal(await page.locator('[data-node]:visible').count(), count === 12 ? 12 : 8)
    await page.setViewportSize({ width: 1280, height: 800 })
    assert.equal(await page.locator('details:visible').count(), 0)
    assert.equal(await page.locator('[data-node]:visible').count(), count)
  })
}

test('a title stays text in the caption, region and full compact SVG export', async (t) => {
  const title = 'Shop <test> & "sale"'
  const scene = { ...longPlan.scene, title }
  const page = await phone(t, figure(scene))
  assert.equal(await page.getByRole('region', { name: title, exact: true }).count(), 1)
  assert.equal(await page.locator('figcaption strong').first().textContent(), title)
  await page.setContent(value(renderSvg(scene, { layout: 'compact' })))
  assert.equal(await page.getByRole('img').count(), 1)
  assert.equal(await page.locator('svg title').textContent(), title)
  assert.equal(await page.locator('svg [data-node]:visible').count(), 26)
  assert.match(await page.locator('svg desc').textContent(), /Marked on the plan: Summer sale, 1 July\./)
  assert.equal(await page.locator('test').count(), 0)
})

test('the player mounts the sectioned figure and leaves the native summaries operable', async (t) => {
  const page = await phone(t, figure(longPlan.scene), true)
  const bundle = await build({
    entryPoints: ['@steamfield/relay/player'], bundle: true, write: false, format: 'iife', globalName: 'relay',
  })
  await page.addScriptTag({ content: bundle.outputFiles[0].text })
  const result = await page.evaluate(async () => {
    const figure = document.querySelector('figure[data-type=gantt]')
    if (!figure) return 'missing plan'
    const loaded = await relay.loadPlayers(figure)
    if (!loaded.ok) return loaded.diagnostics
    const player = relay.mount(figure)
    return player.ok ? player.value.snapshot() : player.diagnostics
  })
  assert.deepEqual(result, { time: 0, poster: true })
  await page.locator('summary').first().press('Enter')
  assert.equal(await page.locator('details [data-node=interviews]').isVisible(), true)
})
