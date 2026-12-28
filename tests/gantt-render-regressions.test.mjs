/** Cases of drawing and describing a plan that the two approved plans don't have. */
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { after, before, test } from 'node:test'
import { chromium } from 'playwright-core'
import { compile } from '@steamfield/relay'
import { layout } from '@steamfield/relay/layout'
import { parse } from '@steamfield/relay/source'
import { outcome } from '@steamfield/relay/story'
import { prepare } from '../dist/core/prepare.js'
import { describe, relations } from '../dist/render/description.js'
import { drawing } from '../dist/render/drawing.js'
import { sectioned } from '../dist/render/gantt-sections.js'
import { allPrints } from '../dist/render/prints/all.js'
import { types } from '../dist/render/svg.js'
import { value } from './fixtures.mjs'
import { longPlan, plan } from './gantt-fixtures.mjs'

const css = readFileSync(new URL(import.meta.resolve('@steamfield/relay/figure.css')), 'utf8')
let browser, page
before(async () => {
  browser = await chromium.launch()
  page = await browser.newPage({ javaScriptEnabled: false })
})
after(() => browser?.close())

const said = (scene) => describe(scene, value(outcome(scene)))
async function draw(scene, layout) {
  await page.setContent('<!doctype html><body style="margin:0">' +
    drawing(types, allPrints, scene, value(outcome(scene)), layout, 'light'))
  return page.locator('svg')
}
const only = (task, extra = {}) => {
  const scene = structuredClone(plan.scene)
  scene.nodes.length = 1
  scene.groups = []
  scene.edges = []
  scene.nodes[0].group = null
  scene.plan = { ...extra, tasks: [{ id: 'retries', ...task }] }
  return scene
}

for (const [when, task, extra, opening] of [
  ['one day', { from: '2027-01-04', to: '2027-01-05' }, {}, 'This plan is on 4 January 2027.'],
  ['one key date', { from: '2027-01-25', to: '2027-01-25', milestone: true }, {}, 'This plan is on 25 January 2027.'],
  ['part of a day', { from: '2027-01-11T09:00:00.000', to: '2027-01-11T17:00:00.000' }, { times: true },
    'This plan is on 11 January 2027, 09:00 to 17:00.'],
  ['times without a day', { from: '2000-01-01T09:00:00.000', to: '2000-01-01T17:00:00.000' },
    { times: true, without: 'date' }, 'This plan runs from 09:00 to 17:00.'],
]) {
  test('a plan of ' + when + ' opens with a sentence that fits it', () => {
    const { description } = said(only(task, extra))
    assert.equal(description.slice(0, opening.length), opening)
  })
}

test('a plan without any title is called Plan, not after its tasks', () => {
  assert.equal(said({ ...plan.scene, title: '' }).title, 'Plan')
})

test('the text says whose task it is, what it changes and what is inside it', async () => {
  const scene = only({
    from: '2027-01-04', to: '2027-01-09',
    changes: { view: 'shop', parts: [{ id: 'bank', name: 'Card provider' }], paths: [] },
  })
  Object.assign(scene.nodes[0], { subtitle: 'Anna <A> team', inside: { type: 'flowchart', count: 2 } })
  const sentence =
    'Retry failed charges, Anna <A> team, 4 to 8 January, not started, 2 inside. Changes Card provider.'
  assert.equal(said(scene).description, 'This plan runs from 4 to 8 January 2027. ' + sentence)
  await page.setContent(relations(scene))
  assert.deepEqual(await page.getByRole('listitem').allTextContents(), [sentence])
})

/** The ten-task plan with changes, drawn from where layout puts everything at this width. */
async function drawAt(width, change) {
  const scene = structuredClone(plan.scene)
  change(scene)
  const { layouts, version, metrics, focus, transcript, ...view } = scene
  scene.layouts.wide = value(await layout(view, width))
  return { svg: await draw(scene, 'wide'), drawn: scene.layouts.wide }
}

for (const [where, width, last] of [
  ['beside its strip', 1088, '11 Feb'],
  ['under dates that are under its name', 640, 'to 2 Oct 2028, 17:30:00.456'],
  ['under its strip on a phone', 328, '11 February, after Fix what they find'],
])
  test('a task says what it opens clear of its other words, ' + where, async () => {
    const { svg, drawn } = await drawAt(width, (scene) => {
      scene.nodes[9].inside = { type: 'flowchart', count: 2 }
      if (width !== 640) return
      scene.plan.times = true
      delete scene.plan.off
      for (const task of scene.plan.tasks) {
        delete task.milestone
        Object.assign(task, { from: '2027-09-30T10:00:00.123', to: '2028-10-02T17:30:00.456' })
      }
    })
    const task = svg.locator('[data-node=open]')
    const box = (words) => task.getByText(words, { exact: true }).boundingBox()
    const [opener, above] = [await box('2 inside'), await box(last)]
    const { strip } = drawn.plan.rows[9]
    const { y, h } = drawn.boxes[9]
    assert.ok(opener.y + 1 >= above.y + (width === 1088 ? 0 : above.height) && opener.y + opener.height <= y + h)
    if (width === 328) assert.ok(opener.y >= strip.y + strip.h)
    else assert.ok(opener.x + opener.width < strip.x)
  })

test('a subtitle wider than a phone is drawn in lines that stay in it', async () => {
  const { svg } = await drawAt(328, (scene) => (scene.nodes[0].subtitle = 'W'.repeat(40)))
  const lines = await svg.getByText(/^W+$/).evaluateAll((all) => all.map((line) => line.getBoundingClientRect()))
  assert.ok(lines.length > 1)
  for (const [i, { x, y, width }] of lines.entries()) {
    assert.ok(x + width <= 328)
    if (i) assert.equal(Math.round(y - lines[i - 1].y), 18)
  }
})

test('the line of a marker starts beside its own name, so it crosses none above', async () => {
  const { svg } = await drawAt(1088, (scene) => (scene.plan.markers = [
    { label: 'First sale', at: '2027-01-06' }, { label: 'Second sale', at: '2027-01-07' },
  ]))
  const tops = await svg.locator('path[stroke-dasharray]').evaluateAll((all) => all.map((line) => line.getBoundingClientRect().y))
  for (const [i, name] of ['First sale', 'Second sale'].entries()) {
    const { y, height } = await svg.getByText(name).boundingBox()
    assert.ok(tops[i] >= y && tops[i] <= y + height, name)
  }
  assert.ok(tops[1] > tops[0])
})

test('a marker on a narrow page stays in the strips when that page gets the arrangement of a phone', async () => {
  const scene = structuredClone(longPlan.scene)
  scene.layouts.wide = scene.layouts.compact
  const svg = await draw(scene, 'wide')
  const heights = await svg.locator('path[stroke-dasharray]').evaluateAll((lines) =>
    lines.map((line) => line.getBoundingClientRect().height))
  assert.deepEqual(new Set(heights), new Set([28]))
})

test('a plan that turns today off has no place for it', async () => {
  for (const layout of ['wide', 'compact']) {
    const scene = structuredClone(plan.scene)
    assert.ok(await (await draw(scene, layout)).locator('[data-today]').count() > 0)
    delete scene.layouts[layout].plan.todayY
    assert.equal(await (await draw(scene, layout)).locator('[data-today]').count(), 0)
  }
})

/** The long plan with its first five tasks before any section. */
function withLooseTasks() {
  const scene = structuredClone(longPlan.scene)
  scene.groups.shift()
  for (const node of scene.nodes.slice(0, 5)) node.group = null
  for (const layout of Object.values(scene.layouts)) layout.groups.shift()
  Object.assign(scene.layouts.compact.plan.sections[0], { group: null, open: true })
  return scene
}

async function phone(scene, mode, colorScheme) {
  await page.emulateMedia({ colorScheme })
  await page.setContent(`<!doctype html><style>${css}</style><figure class="relay-figure" data-mode="${mode}">` +
    `<div class="relay-map">${sectioned(scene, 'shop', 'light', allPrints)}</div></figure>`)
}

test('tasks before the first section are always in sight on a phone', async () => {
  await phone(withLooseTasks(), 'light', 'light')
  assert.equal(await page.locator('details').count(), 4)
  assert.equal(await page.locator('[data-node=interviews]').isVisible(), true)
  const ids = await page.locator('[data-node]').evaluateAll((nodes) => nodes.map((node) => node.dataset.node))
  assert.deepEqual(ids, longPlan.view.nodes.map(({ id }) => id))
  assert.ok(said(withLooseTasks()).description.startsWith(
    'This plan runs from 4 January to 21 September 2027. Interview 30 shoppers, 4 to 22 January, done.'))
})

test('the ground and the strips of a section follow a page that turns dark', async () => {
  const colors = () => page.locator('details').first().evaluate((section) => [
    getComputedStyle(section, '::before').backgroundColor,
    getComputedStyle(section.querySelector('.relay-closed rect')).fill,
  ])
  await phone(longPlan.scene, 'auto', 'light')
  assert.deepEqual(await colors(), ['rgb(230, 233, 255)', 'rgb(255, 255, 255)'])
  await page.emulateMedia({ colorScheme: 'dark' })
  assert.deepEqual(await colors(), ['rgb(34, 41, 74)', 'rgb(20, 27, 25)'])
})

test('closing a section moves the next one up by exactly the height of its tasks', async () => {
  await phone(longPlan.scene, 'light', 'light')
  const top = async (i) => (await page.locator('details').nth(i).boundingBox()).y
  const map = (await page.locator('.relay-sections').boundingBox()).y
  assert.deepEqual([await top(0) - map, await top(1) - map], [66, 180])
  await page.locator('summary').first().click()
  assert.equal(await top(1) - map, 566)
})

test('a linked task in an open section is a tab stop in the text version, not in the drawing', async () => {
  const scene = structuredClone(longPlan.scene)
  scene.nodes[5].href = 'https://example.org/retries'
  await phone(scene, 'light', 'light')
  const link = page.locator('[data-node=retries] a')
  assert.equal(await link.isVisible(), true)
  assert.equal(await link.evaluate((element) => element.tabIndex), -1)
  await page.setContent(relations(scene))
  assert.equal(await page.getByRole('link', { name: 'Retry failed charges' }).count(), 1)
})

for (const width of [640, 1088])
  test('a marker and today clear long names and still reach the bars at ' + width + ' px', async () => {
    const heading = 'Transfer customer data to the new payments provider and verify transaction logs'
    const marker = 'Freeze payments and check that all customer balances are correct'
    const scene = value(await prepare(value(parse(`gantt
section ${heading}
Export records :a, 2027-01-04, 28d
${marker} :vert, f, 2027-01-10, 0d`)), width))
    const svg = await draw(scene, 'wide')
    const names = await Promise.all([marker, heading].map((name) => svg.getByText(name).boundingBox()))
    const lines = await svg.locator('path[stroke-dasharray], [data-today=line]').evaluateAll((all) =>
      all.map((line) => {
        if (line.dataset.today) return { top: +line.dataset.top, bottom: +line.dataset.bottom }
        const { x, y, height } = line.getBBox()
        return { x, top: y, bottom: y + height }
      }))
    const { strip } = scene.layouts.wide.plan.rows[0]
    for (const today of [false, true]) {
      const spans = lines.filter(({ x }) => (x === undefined) === today)
      assert.ok(spans.some(({ top, bottom }) => top <= strip.y && bottom >= strip.y + strip.h))
      for (const { x, top, bottom } of spans)
        for (const box of names) {
          if (!today && (x < box.x || x > box.x + box.width)) continue
          assert.ok(bottom <= box.y || top >= box.y + box.height, today ? 'Today crosses text' : 'Marker crosses text')
        }
    }
  })

test('a screen reader gets no extra commas where the section dates wrap', async () => {
  const scene = value(await compile('gantt\ndateFormat YYYY-MM-DD HH:mm\nsection Move\n' +
    'A :a, 2027-09-28 08:00, 1d\n' + 'B :2h\n'.repeat(12)))
  await phone(scene, 'light', 'light')
  assert.equal(await page.locator('summary span').textContent(),
    'Move, 13 tasks, 28 September, 08:00 to 30 September, 08:00')
})
