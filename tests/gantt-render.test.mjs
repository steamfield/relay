/** What a reader can see in the two drawings, and hear without them. */
import assert from 'node:assert/strict'
import { after, before, test } from 'node:test'
import { chromium } from 'playwright-core'
import { outcome } from '@steamfield/relay/story'
import { describe, relations } from '../dist/render/description.js'
import { drawing } from '../dist/render/drawing.js'
import { allPrints } from '../dist/render/prints/all.js'
import { types } from '../dist/render/svg.js'
import { value } from './fixtures.mjs'
import { longPlan, plan } from './gantt-fixtures.mjs'
import { strange, toHex } from './palettes.mjs'

let browser, page
before(async () => {
  browser = await chromium.launch()
  page = await browser.newPage({ javaScriptEnabled: false })
})
after(() => browser?.close())

// renderSvg and renderFigure both require lane 1e's scene check. Exercise their drawing and
// text entries directly, so a wording case can change dates without also laying out new bars.
async function read(view = plan.scene, layout = 'wide', mode = 'light') {
  const frame = value(outcome(view))
  if (layout === 'text') {
    await page.setContent(relations(view))
    return [describe(view, frame).description, (await page.locator('body').innerText()).replace(/\s+/g, ' ')]
  }
  const svg = drawing(types, allPrints, view, frame, layout, mode)
  await page.setContent('<!doctype html><body style="margin:0">' + svg)
  return page.locator('svg')
}

// Read painted bounds in drawing coordinates, including translations on parent groups.
async function marks(svg) {
  const shapes = await svg.locator('*').evaluateAll((elements) =>
    elements.filter((e) => e instanceof SVGGeometryElement).map((e) => {
      const { x, y, width: w, height: h } = e.getBoundingClientRect()
      const style = getComputedStyle(e)
      const inside = (a, b) => e.isPointInFill(new DOMPoint(a, b).matrixTransform(e.getScreenCTM().inverse()))
      const diamond = w === 18 && h === 18 && inside(x + 9, y + 1) && inside(x + 1, y + 9) &&
        inside(x + 17, y + 9) && inside(x + 9, y + 17) && !inside(x + 2, y + 2)
      return { x, y, w, h, diamond, fill: style.fill, stroke: style.stroke,
        weight: parseFloat(style.strokeWidth), dash: style.strokeDasharray }
    }))
  return shapes.map((s) => ({ ...s, fill: toHex(s.fill), stroke: toHex(s.stroke) }))
}

const labels = (root) => root.locator('text').allTextContents()
const key = ['done', 'under way', 'not started', 'critical', 'key date', 'days off']

test('both drawings have one full-row target per task, ordered sections and no dependency arrows', async () => {
  for (const layout of ['wide', 'compact']) {
    const svg = await read(longPlan.scene, layout)
    const ids = (field) => svg.locator('[data-' + field + ']').evaluateAll(
      (elements, key) => elements.map((e) => e.dataset[key]), field)
    assert.deepEqual(await ids('group'), ['section 1', 'section 2', 'section 3', 'section 4', 'section 5'])
    assert.deepEqual(await ids('node'), [
      'interviews', 'budget', 'map', 'pick', 'signed', 'retries', 'provider', 'refunds', 'gifts', 'tax',
      'old', 'carts', 'dates', 'parcel', 'returns', 'split', 'email', 'printers', 'stock', 'train', 'both',
      'test', 'help', 'fix', 'rehearsal', 'open',
    ])
    assert.equal(await svg.locator('[data-route], [data-terminal]').count(), 0)
    const faces = await svg.locator('[data-node]').evaluateAll((nodes) => nodes.map((node) => {
      const rect = node.querySelector('.face')?.getBoundingClientRect()
      return rect && [rect.x, rect.y, rect.width, rect.height]
    }))
    assert.deepEqual(faces, longPlan.scene.layouts[layout].boxes.map(({ x, y, w, h }) => [x, y, w, h]))
  }
})

test('wide rows give short dates and phone rows spell out progress or the task they wait for', async () => {
  for (const [layout, active, waiting] of [
    ['wide', '11 to 22 Jan', '28 Jan to 3 Feb'],
    ['compact', '11 to 22 January, under way', '28 January to 3 February, after Show delivery dates'],
  ]) {
    const svg = await read(plan.scene, layout)
    const row = async (id) => (await labels(svg.locator('[data-node=' + id + ']'))).join(' ')
    assert.equal(await row('provider'), 'Move to the new card provider ' + active)
    assert.equal(await row('email'), 'Email order updates ' + waiting)
    assert.ok(!(await labels(svg)).includes('Checkout rebuild'))
  }
})

test('done has a quiet fill and check, under way has a blue offset, and only critical bars are heavy', async () => {
  const shapes = await marks(await read())
  const bar = (x, y) => shapes.filter((s) => s.x === x && s.y === y && s.h === 18)
  const line = (x, y) => bar(x, y).filter((s) => s.stroke).map((s) => [s.stroke, s.weight])
  assert.ok(bar(385, 84).some((s) => s.fill === '#e4ece8'))
  assert.ok(shapes.some((s) => s.stroke === '#12694f' && s.x >= 419 && s.x < 431 && s.y < 99))
  assert.deepEqual(line(498, 122), [['#2254b5', 3]])
  assert.ok(bar(502, 126).some((s) => s.fill === '#2254b5' && s.w === 192))
  assert.deepEqual(line(547, 297), [['#2254b5', 1.25]])
  assert.deepEqual(line(773, 335), [['#36443e', 1.25]])
  assert.deepEqual(line(773, 434), [['#36443e', 3]])
  assert.ok(bar(773, 335).some((s) => s.fill === '#ffffff'))
})

test('a key date is a filled diamond, with a check beside it only when done', async () => {
  const shapes = await marks(await read(longPlan.scene))
  const diamonds = shapes.filter((s) => s.diamond && s.fill === '#36443e' && s.y < 1371)
  assert.deepEqual(diamonds.map((s) => [s.x, s.y]), [[506, 256], [819, 545], [1030, 1298]])
  const checks = shapes.filter((s) => s.stroke === '#12694f' && s.y >= 250 && s.y < 280)
  assert.equal(checks.length, 1)
  assert.ok(checks[0].x > 524)
  assert.ok(!shapes.some((s) => s.stroke === '#12694f' && s.y >= 539 && s.y < 569))
})

for (const [name, scene, paper, tint, face, action, done] of [
  ['dark', plan.scene, '#141b19', '#30433c', '#1b2824', '#95baff', '#77d7b3'],
  ['team', { ...plan.scene, palette: strange }, '#c04000', '#c04202', '#c04101', '#c04b0b', '#c04d0d'],
]) {
  test(name + ' colors reach the strips, days off, bars, checks and key', async () => {
    const shapes = await marks(await read(scene, 'wide', 'dark'))
    const filled = (x, y, w, color) => shapes.some((s) => s.x === x && s.y === y && s.w === w && s.fill === color)
    assert.ok(filled(384, 78, 679, paper))
    assert.ok(filled(465, 78, 32, tint))
    assert.ok(filled(498, 122, 192, face))
    for (const color of [action, done]) {
      assert.ok(shapes.some((s) => s.stroke === color && s.y < 607))
      assert.ok(shapes.some((s) => s.stroke === color && s.y >= 607))
    }
  })
}

test('Summer sale crosses the wide chart behind the bars, and only the strips on a phone', async () => {
  for (const layout of ['wide', 'compact']) {
    const svg = await read(longPlan.scene, layout)
    const shapes = await marks(svg)
    const lines = shapes.filter((s) => s.dash === '5px, 4px' && s.stroke === '#36443e')
    assert.equal((await labels(svg)).filter((s) => s === 'Summer sale').length, 1)
    if (layout === 'wide') {
      assert.equal(lines.length, 1)
      assert.equal(lines[0].x, 835)
      assert.ok(lines[0].y <= 98 && lines[0].y + lines[0].h >= 1322)
    } else {
      assert.deepEqual(lines.map(({ x, y, h }) => [x, y, h]),
        longPlan.phone.plan.rows.map(({ strip }) => [209, strip.y, strip.h]))
    }
    const line = layout === 'wide' ? lines[0] : lines[18]
    const bar = shapes.find((s) => s.h === 18 && s.weight === 3 && s.stroke === '#36443e' &&
      s.x < line.x && s.x + s.w > line.x)
    assert.ok(shapes.indexOf(line) < shapes.indexOf(bar))
  }
})

test('the still reserves empty places for today and its name, without choosing a day', async () => {
  const svg = await read(plan.scene, 'compact')
  const slots = svg.locator('g[data-today]')
  assert.ok(await slots.count() >= 2)
  assert.equal(await slots.locator('*').count(), 0)
  assert.ok(await slots.first().evaluate((slot) => {
    const firstBar = [...document.querySelectorAll('svg *')].find((e) => {
      const { x, y, width, height } = e.getBoundingClientRect()
      return x === 13 && y === 133 && width === 33 && height === 18
    })
    return firstBar && (slot.compareDocumentPosition(firstBar) & Node.DOCUMENT_POSITION_FOLLOWING)
  }))
  assert.doesNotMatch((await labels(svg)).join(' '), /today/i)
})

async function legend(svg, top) {
  return svg.locator('text').evaluateAll((texts, top) => texts.map((e) => {
    const { x, y, right, bottom } = e.getBoundingClientRect()
    return { label: e.textContent, x, y, right, bottom }
  }).filter((t) => t.y >= top).sort((a, b) => a.y - b.y || a.x - b.x), top)
}

for (const width of [328, 288]) {
  test('all six legend entries wrap in order without clipping at ' + width + ' px', async () => {
    const scene = structuredClone(plan.scene)
    scene.layouts.compact.width = width
    const svg = await read(scene, 'compact')
    const entries = await legend(svg, 1168)
    assert.deepEqual(entries.map((e) => e.label), key)
    assert.ok(entries.at(-1).y > entries[0].y)
    const { height } = await svg.boundingBox()
    for (const [i, e] of entries.entries()) {
      assert.ok(e.x >= 0 && e.right <= width && e.bottom <= height, e.label)
      if (i) assert.ok(entries[i - 1].right < e.x || entries[i - 1].bottom <= e.y, e.label)
    }
  })
}

test('undrawn days off and unused task states have no legend entries', async () => {
  const long = await legend(await read(longPlan.scene), 1371)
  assert.deepEqual(long.map((e) => e.label), key.slice(0, 5))
  const scene = structuredClone(plan.scene)
  scene.plan.tasks = scene.plan.tasks.map(({ id, from, to, milestone }) =>
    milestone ? { id, from, to, milestone } : { id, from, to })
  for (const row of scene.layouts.wide.plan.rows) delete row.check
  const few = await legend(await read(scene), 607)
  assert.deepEqual(few.map((e) => e.label), ['not started', 'key date', 'days off'])
})

test('two started tasks need no entry for a future task or a key date', async () => {
  const scene = payments()
  scene.nodes.length = scene.plan.tasks.length = scene.groups[0].nodes.length = 2
  scene.edges.length = 1
  const { wide } = scene.layouts
  wide.groups.length = 1
  wide.boxes.length = wide.plan.rows.length = 2
  const entries = await legend(await read(scene), 607)
  assert.deepEqual(entries.map((e) => e.label), ['done', 'under way', 'critical', 'days off'])
})

function payments() {
  const scene = structuredClone(plan.scene)
  scene.nodes.length = scene.plan.tasks.length = 3
  scene.groups.length = 1
  scene.nodes[2].label = 'Cut over'
  scene.edges = [
    { ...scene.edges[0], id: 'retries>provider', from: 'retries', to: 'provider' },
    scene.edges[0],
  ]
  return scene
}

test('the text starts with the actual span and lists critical tasks and prerequisites by section', async () => {
  const sentences = [
    'This plan runs from 4 to 25 January 2027.',
    'Retry failed charges, 4 to 8 January, done.',
    'Move to the new card provider, 11 to 22 January, under way, critical, after Retry failed charges.',
    'Cut over, 25 January, key date, after Move to the new card provider.',
  ]
  for (const words of await read(payments(), 'text')) {
    assert.ok(words.startsWith(sentences[0]), words)
    for (const sentence of sentences) assert.ok(words.includes(sentence), words)
    assert.doesNotMatch(words, /→/)
  }
  const list = page.getByRole('listitem').filter({ hasText: 'Payments' })
  assert.deepEqual(await list.getByRole('listitem').allTextContents(), sentences.slice(1))
})

test('two sections called Payments keep their own tasks, even with a name in Arabic', async () => {
  const scene = structuredClone(plan.scene)
  scene.groups[1].label = 'Payments'
  scene.nodes[3].label = 'حفظ السلة'
  for (const { boxes, plan } of Object.values(scene.layouts)) {
    boxes[3].lines = plan.rows[3].name.lines = ['حفظ السلة']
  }
  const svg = await read(scene)
  assert.equal((await labels(svg)).filter((s) => s === 'Payments').length, 2)
  assert.deepEqual(await labels(svg.locator('[data-node=carts]')), ['حفظ السلة', '4 to 13 Jan'])
  await read(scene, 'text')
  const sections = page.getByRole('listitem').filter({ hasText: 'Payments' })
  assert.equal(await sections.count(), 2)
  assert.deepEqual(await sections.nth(1).getByRole('listitem').allTextContents(), [
    'حفظ السلة, 4 to 13 January, done.',
    'Show delivery dates, 14 to 27 January, under way.',
    'Email order updates, 28 January to 3 February, not started, after Show delivery dates.',
  ])
})

test('the text names both prerequisites and ends with the marker after the tasks', async () => {
  for (const words of await read(longPlan.scene, 'text')) {
    const task = 'Switch the old provider off, 28 June, key date, after Gift cards and Sales tax for 12 countries.'
    assert.ok(words.includes(task), words)
    assert.ok(words.endsWith('Marked on the plan: Summer sale, 1 July.'), words)
  }
})

test('dates that cross New Year give both years and later dates keep their year', async () => {
  const scene = payments()
  scene.plan.tasks = [
    { id: 'retries', from: '2027-12-20', to: '2028-01-06' },
    { id: 'provider', from: '2028-01-03', to: '2028-01-09' },
    { id: 'old', from: '2028-01-10', to: '2028-01-10', milestone: true },
  ]
  scene.edges = []
  for (const words of await read(scene, 'text')) {
    assert.ok(words.includes('Retry failed charges, 20 December 2027 to 5 January 2028, not started.'))
    assert.ok(words.includes('Move to the new card provider, 3 to 8 January 2028, not started.'))
  }
})

test('a plan without a year keeps the scheduling year out of the entire text', async () => {
  const scene = payments()
  scene.plan.without = 'year'
  for (const task of scene.plan.tasks) {
    task.from = task.from.replace('2027', '2000')
    task.to = task.to.replace('2027', '2000')
  }
  for (const words of await read(scene, 'text')) {
    assert.ok(words.startsWith('This plan runs from 4 to 25 January.'))
    assert.doesNotMatch(words, /\d{4}/)
  }
})

for (const [without, when] of [[undefined, '11 January, 09:00 to 17:00'], ['date', '09:00 to 17:00']]) {
  test('the text gives ' + when + ' without rounding off the end', async () => {
    const scene = payments()
    scene.nodes.length = scene.groups[0].nodes.length = 1
    scene.edges = []
    scene.plan = { times: true, without, tasks: [
      { id: 'retries', from: '2027-01-11T09:00:00.000', to: '2027-01-11T17:00:00.000', status: 'done' },
    ] }
    for (const words of await read(scene, 'text')) {
      assert.ok(words.includes('Retry failed charges, ' + when + ', done.'), words)
      if (without) assert.doesNotMatch(words, /January|2027/)
    }
  })
}
