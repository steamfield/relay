/** Cases of drawing and describing a plan that the two approved plans don't have. */
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { after, before, test } from 'node:test'
import { chromium } from 'playwright-core'
import { outcome } from 'relay-diagrams/story'
import { describe, relations } from '../dist/render/description.js'
import { drawing } from '../dist/render/drawing.js'
import { sectioned } from '../dist/render/gantt-sections.js'
import { types } from '../dist/render/svg.js'
import { value } from './fixtures.mjs'
import { longPlan, plan } from './gantt-fixtures.mjs'

const css = readFileSync(new URL(import.meta.resolve('relay-diagrams/figure.css')), 'utf8')
let browser, page
before(async () => {
  browser = await chromium.launch()
  page = await browser.newPage({ javaScriptEnabled: false })
})
after(() => browser?.close())

const said = (scene) => describe(scene, value(outcome(scene)))
async function draw(scene, layout) {
  await page.setContent('<!doctype html><body style="margin:0">' +
    drawing(types, scene, value(outcome(scene)), layout, 'light'))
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

test('a task that opens a diagram says so clear of its other words and its strip', async () => {
  for (const layout of ['wide', 'compact']) {
    const scene = structuredClone(plan.scene)
    scene.nodes[9].inside = { type: 'flowchart', count: 2 }
    const geometry = scene.layouts[layout]
    geometry.boxes[9].h += 20
    if (layout === 'wide') geometry.plan.rows[9].strip.h += 20
    const task = (await draw(scene, layout)).locator('[data-node=open]')
    const box = (words) => task.getByText(words, { exact: true }).boundingBox()
    const [opener, name] = [await box('2 inside'), await box('Open to everyone')]
    const { strip } = geometry.plan.rows[9]
    const { y, h } = geometry.boxes[9]
    assert.ok(opener.y >= name.y + name.height - 3 && opener.y + opener.height <= y + h + 4)
    if (layout === 'wide') assert.ok(opener.x + opener.width < strip.x)
    else assert.ok(opener.y >= strip.y + strip.h)
  }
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

async function phone(scene, theme, colorScheme) {
  await page.emulateMedia({ colorScheme })
  await page.setContent(`<!doctype html><style>${css}</style><figure class="relay-figure" data-theme="${theme}">` +
    `<div class="relay-map">${sectioned(scene, 'shop', 'light')}</div></figure>`)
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
