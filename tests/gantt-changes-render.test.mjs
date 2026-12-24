/** What a reader can follow from a plan before the page loads any scripts. */
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { after, test } from 'node:test'
import { fromHtml } from 'hast-util-from-html'
import { chromium } from 'playwright-core'
import { renderSheet } from '@steamfield/relay/author'
import { layout } from '@steamfield/relay/layout'
import { renderFigure, renderSvg } from '@steamfield/relay/render'
import { figure } from '../dist/render/figure.js'
import { value } from './fixtures.mjs'
import { linkedPlan, longPlan, plan } from './gantt-fixtures.mjs'

const css = readFileSync(new URL(import.meta.resolve('@steamfield/relay/figure.css')), 'utf8')
const linked = (scene = linkedPlan.scene, ties = linkedPlan.ties, theme = 'light') =>
  value(figure(scene, 'checkout', theme, undefined, false, ties))

// Changes to the words or calendar need matching drawings at both widths.
async function redraw(view) {
  const wide = value(await layout(view, 1088))
  const compact = value(await layout(view, 328))
  return { ...plan.scene, ...view, layouts: { wide, compact } }
}

let browser
after(() => browser?.close())
async function show(t, html, width = 1088) {
  browser ??= await chromium.launch()
  const page = await browser.newPage({ viewport: { width, height: 900 }, javaScriptEnabled: false })
  t.after(() => page.close())
  page.setDefaultTimeout(5000)
  await page.setContent('<!doctype html><style>body{margin:0}' + css + '</style>' + html)
  return page
}

const provider = 'Changes Payments and Card provider'
const arrow = '\u00a0→'
const action = 'rgb(34, 84, 181)'
const muted = 'rgb(82, 96, 91)'
const row = (page, id) => page.locator('[data-layout]:visible [data-node=' + id + ']')

const changes = (root) => root.locator('text').evaluateAll((texts) =>
  texts.filter((e) => e.textContent.startsWith('Changes ')).map((e) => {
    const { fill, fontWeight } = getComputedStyle(e)
    return [e.textContent, fill, fontWeight]
  }))

for (const [width, theme, blue, quiet] of [
  [1088, 'light', action, muted],
  [328, 'dark', 'rgb(149, 186, 255)', 'rgb(186, 201, 194)'],
]) {
  test('only reachable tasks have a blue arrow at ' + width + ' px', async (t) => {
    const page = await show(t, linked(linkedPlan.scene, linkedPlan.ties, theme), width)
    const drawing = page.locator('[data-layout]:visible')
    assert.deepEqual(await changes(drawing.locator('[data-task]')), [
      ['Changes Payments' + arrow, blue, '650'],
      [provider + arrow, blue, '650'],
      ['Changes Carts' + arrow, blue, '650'],
      ['Changes Orders and Email', quiet, '650'],
    ])
    const targets = await drawing.locator('[data-task]').evaluateAll((elements) => elements.map((e) =>
      [e.closest('[data-node]')?.dataset.node, e.localName, e.dataset.task, e.getAttribute('tabindex')]))
    assert.deepEqual(targets, [
      ['retries', 'a', 'retries', '-1'], ['provider', 'a', 'provider', '-1'],
      ['carts', 'a', 'carts', '-1'], ['email', 'g', 'email', null],
    ])
    const plain = row(page, 'email')
    assert.equal(await plain.locator('a, [href]').count(), 0)
    assert.doesNotMatch(await plain.textContent(), /→/)
    assert.equal(await drawing.locator('a').count(), 3)
  })
}

test('a stray address cannot claim another task or shorten its 128-character destination', async (t) => {
  const id = 's'.repeat(125) + '-v0'
  const links = [
    { task: 'missing', to: 'other', figureId: 'other-v0' },
    { task: 'provider', to: 'shop', figureId: id },
  ]
  const page = await show(t, linked(linkedPlan.scene, { links }))
  const addresses = await page.locator('a').evaluateAll((links) => links.map((a) =>
    [a.dataset.task, a.dataset.relayTo, a.getAttribute('href')]))
  assert.deepEqual(addresses, Array(3).fill(['provider', 'shop', '#' + id]))
})

for (const [name, width, x, y] of [
  ['wide bar', 1088, 590, 155],
  ['empty wide strip', 1088, 1000, 155],
  ['phone bar', 328, 100, 268],
  ['empty phone strip', 328, 280, 268],
]) {
  test('a click on the ' + name + ' lands on the row face and follows the link', async (t) => {
    const page = await show(t, linked() + '<div id="shop-v0"></div>', width)
    const svg = page.locator('svg:visible')
    const point = await svg.evaluate((svg, [x, y]) => {
      const p = new DOMPoint(x, y).matrixTransform(svg.getScreenCTM())
      return { x: p.x, y: p.y }
    }, [x, y])
    const hit = await page.evaluate(({ x, y }) => {
      const face = document.elementFromPoint(x, y)
      return face.matches('.face') && face.closest('a')?.dataset.task
    }, point)
    assert.equal(hit, 'provider')
    await page.mouse.click(point.x, point.y)
    await page.locator('#shop-v0:target').waitFor({ state: 'attached' })
  })
}

test('Tab skips the drawing and visits each Changes sentence once, leaving punctuation outside', async (t) => {
  const page = await show(t, linked() + '<button>Next</button>')
  const caption = page.locator('figcaption')
  const links = await caption.locator('a').evaluateAll((links) => links.map((a) =>
    [a.textContent, a.nextSibling?.textContent.trim(), a.getAttribute('tabindex')]))
  assert.deepEqual(links, [
    ['Changes Payments', '.', null], [provider, '.', null], ['Changes Carts', '.', null],
  ])
  assert.match(await caption.textContent(), /after Show delivery dates\. Changes Orders and Email\./)
  await page.getByRole('region').focus()
  for (const task of ['retries', 'provider', 'carts']) {
    await page.keyboard.press('Tab')
    assert.equal(await caption.locator('a:focus[data-task=' + task + '][href="#shop-v0"]').count(), 1)
  }
  await page.keyboard.press('Tab')
  assert.equal(await page.locator('button:focus').count(), 1)
})

test('hovering the row underlines only what changes and moves no words', async (t) => {
  const page = await show(t, linked())
  const drawing = page.locator('svg:visible')
  const underlined = () => drawing.locator('text').evaluateAll((texts) => texts
    .filter((e) => getComputedStyle(e).textDecorationLine.includes('underline')).map((e) => e.textContent))
  const positions = () => drawing.locator('text').evaluateAll((texts) =>
    texts.map((e) => e.getBoundingClientRect().toJSON()))
  const before = await positions()
  assert.deepEqual(await underlined(), [])
  await row(page, 'provider').hover()
  assert.deepEqual(await underlined(), [provider + arrow])
  assert.deepEqual(await positions(), before)
  const plain = await row(page, 'email').getByText('Changes Orders and Email').boundingBox()
  await page.mouse.move(plain.x + plain.width / 2, plain.y + plain.height / 2)
  assert.deepEqual(await underlined(), [])
})

// The drawing skips Tab, but the return from a system can focus its row.
async function checkRing(page, link) {
  const ring = () => link.evaluate((a, blue) => {
    const face = a.querySelector('.face').getBoundingClientRect()
    const row = a.closest('[data-node]')
    return [row, ...row.querySelectorAll('*')].some((e) => {
      const style = getComputedStyle(e)
      const box = e.getBoundingClientRect()
      const stroke = style.stroke === blue && style.strokeWidth === '2px'
      const outline = style.outlineColor === blue && style.outlineWidth === '2px' &&
        style.outlineStyle !== 'none'
      return (stroke || outline) && box.left <= face.left && box.right >= face.right &&
        box.top <= face.top && box.bottom >= face.bottom
    })
  }, action)
  assert.equal(await ring(), false)
  await page.keyboard.press('Tab')
  await link.focus()
  assert.equal(await ring(), true)
}

test('the focused link encloses all the words and outlines the whole wide row', async (t) => {
  const page = await show(t, linked())
  const link = row(page, 'provider').locator('a')
  assert.deepEqual(await link.locator('text').allTextContents(), [
    'Move to the new card provider', '11 to 22 Jan', provider + arrow,
  ])
  // The slab of a bar under way can stand 4 px past the row.
  const face = await link.locator('.face').evaluate((e) => {
    const { x, y, width, height } = e.getBBox()
    return [x, y, width, height]
  })
  assert.deepEqual(face, [14, 132, 1053, 46])
  const shapes = await link.locator('rect').evaluateAll((rects) =>
    rects.map((rect) => [rect.getBBox().width, rect.getBBox().height]))
  assert.ok(!shapes.some(([w, h]) => (w === 679 && h === 46) || (w === 192 && h === 18)),
    'the strip and bar stay outside the link')
  await checkRing(page, link)
})

test('opening a phone section reveals its focusable row but adds no Tab stop', async (t) => {
  const view = structuredClone(longPlan.view)
  view.plan.tasks[0].changes = linkedPlan.view.plan.tasks[0].changes
  const links = [{ task: 'interviews', to: 'shop', figureId: 'shop-v0' }]
  const page = await show(t, linked(await redraw(view), { links }), 328)
  const section = page.locator('details').first()
  const link = section.locator('[data-node=interviews] a[data-task=interviews][href="#shop-v0"]')
  assert.equal(await link.count(), 1)
  assert.equal(await link.isVisible(), false)
  const heading = section.locator('summary')
  await heading.press('Enter')
  assert.equal(await link.isVisible(), true)
  assert.equal(await link.getAttribute('tabindex'), '-1')
  await page.keyboard.press('Tab')
  assert.match(await page.locator('summary:focus').textContent(), /Payments/)
  await checkRing(page, link)
})

test('the drawing names the tags while the text and description explain what changes inside', async (t) => {
  const view = structuredClone(linkedPlan.view)
  view.plan.tasks[1].changes = {
    view: 'shop',
    parts: [{ id: 'payments', name: 'Payments' }, { id: 'orders', name: 'Orders' }],
    paths: [{ path: 'shop.payments.retries', name: 'Retries' }, { path: 'shop.orders', name: 'Orders' }],
  }
  const scene = await redraw(view)
  const page = await show(t, linked(scene))
  assert.deepEqual(await changes(row(page, 'provider')), [
    ['Changes Payments and Orders' + arrow, action, '650'],
  ])
  const words = 'Changes Retries, inside Payments, and Orders'
  assert.deepEqual(await page.locator('figcaption a[data-task=provider]').allTextContents(), [words])
  await page.setContent(value(renderSvg(scene)))
  const desc = page.locator('desc')
  assert.ok((await desc.textContent()).includes(words + '.'))
  assert.equal(await desc.locator('*').count(), 0)
  assert.doesNotMatch(await desc.textContent(), /→|#shop|<a\b/)
})

test('a view and a whole system keep their own names and destinations', async (t) => {
  const view = structuredClone(plan.view)
  view.plan.tasks[0].changes = {
    view: 'shop.payments', place: 'Payments', parts: [{ id: 'retries', name: 'Retries' }],
    paths: [{ path: 'shop.payments.retries', name: 'Retries' }],
  }
  view.plan.tasks[1].changes = {
    view: 'shop', place: 'Online shop', parts: [], paths: [{ path: 'shop', name: 'Online shop' }],
  }
  const links = [
    { task: 'provider', to: 'shop', figureId: 'shop-v0' },
    { task: 'retries', to: 'shop.payments', figureId: 'shop-v1' },
  ]
  const html = linked(await redraw(view), { links })
  const page = await show(t, html)
  assert.deepEqual(await changes(page.locator('svg:visible')), [
    ['Changes Retries in Payments' + arrow, action, '650'], ['Changes Online shop' + arrow, action, '650'],
  ])
  for (const root of ['svg:visible', 'figcaption']) {
    const addresses = await page.locator(root + ' a').evaluateAll((links) =>
      links.map((a) => [a.dataset.relayTo, a.getAttribute('href')]))
    assert.deepEqual(addresses, [['shop.payments', '#shop-v1'], ['shop', '#shop-v0']])
  }
  assert.deepEqual(dataOf(html).tasks.map(({ place, paths }) => [place, paths]), [
    ['Payments', ['shop.payments.retries']], ['Online shop', ['shop']],
  ])
})

test('markup and Arabic in a name survive both drawings, the caption and the inert script', async (t) => {
  const view = structuredClone(linkedPlan.view)
  const name = 'دفع & <b>Pay</b></script>'
  const change = view.plan.tasks[0].changes
  change.parts = [{ id: 'payments', name }]
  change.paths[0].name = name
  const html = linked(await redraw(view))
  const page = await show(t, html)
  const words = 'Changes ' + name
  for (const layout of ['wide', 'compact']) {
    const texts = page.locator('[data-layout=' + layout + '] a[data-task=retries] text')
    const labels = await texts.allTextContents()
    assert.ok(labels.join(' ').endsWith(words + arrow), labels.join(' '))
  }
  assert.deepEqual(await page.locator('figcaption a[data-task=retries]').allTextContents(), [words])
  assert.equal(await page.locator('b').count(), 0)
  assert.equal(dataOf(html).tasks[0].parts[0].name, name)
})

for (const [count, names, words] of [
  [2, ['Customer orders', 'Card provider', 'Payments'], 'Changes Customer orders, Card provider and Payments'],
  [3, ['Payments', 'Card provider', 'Checkout', 'Accounts', 'Refunds', 'Delivery dates'],
    'Changes Payments, Card provider, Checkout, Accounts, Refunds and Delivery dates'],
]) {
  test(count + ' lines on a phone keep their places with one arrow or none', async (t) => {
    const view = structuredClone(linkedPlan.view)
    view.nodes[1].subtitle = 'Anna'
    const parts = names.map((name, i) => ({ id: 'p' + i, name }))
    const paths = parts.map(({ id, name }) => ({ path: 'shop.' + id, name }))
    view.plan.tasks[1].changes = { view: 'shop', parts, paths }
    const scene = await redraw(view)
    const page = await show(t, linked(scene), 328)
    const task = row(page, 'provider')
    const lines = () => task.locator('text').evaluateAll((texts) => texts.map((e) => {
      const { x, y, right, bottom } = e.getBoundingClientRect()
      return { text: e.textContent, x, y, right, bottom }
    }))
    const drawn = await lines()
    assert.deepEqual(await task.locator('a text').allTextContents(), drawn.map((line) => line.text))
    assert.ok(drawn.some((line) => line.text === 'Anna'))
    const wrapped = drawn.slice(drawn.findIndex((line) => line.text.startsWith('Changes ')))
    assert.equal(wrapped.length, count)
    assert.equal(wrapped.map((line) => line.text).join(' '), words + arrow)
    assert.notEqual(wrapped.at(-1).text.trim(), '→')
    for (const [i, line] of drawn.entries()) {
      assert.ok(line.x >= 0 && line.right <= 328, line.text)
      if (i) assert.ok(line.y >= drawn[i - 1].bottom, line.text)
    }
    const plain = value(renderFigure(scene, { instanceId: 'preview' }))
    await page.setContent('<!doctype html><style>body{margin:0}' + css + '</style>' + plain)
    assert.deepEqual((await lines()).map(({ text, x, y }) => [text, x, y]),
      drawn.map(({ text, x, y }) => [text.replace(arrow, ''), x, y]))
  })
}

for (const format of ['renderFigure', 'renderSvg', 'renderSheet']) {
  test(format + ' leaves the words muted without an address or arrow', async (t) => {
    const scene = linkedPlan.scene
    const range = { start: 0, end: 1, line: 1, column: 1 }
    const view = { scene, id: 'plan', fit: { kind: 'fits' }, range, fence: range, notes: [] }
    const root = { path: 'plan', id: 'root', views: [view], html: '' }
    const html = format === 'renderFigure' ? value(renderFigure(scene, { instanceId: 'preview' }))
      : format === 'renderSvg' ? value(renderSvg(scene)) : value(renderSheet([root])).pictures[0].html
    const page = await show(t, html)
    assert.deepEqual(await changes(row(page, 'provider')), [[provider, muted, '650']])
    assert.equal(await page.locator('svg a, figcaption a').count(), 0)
    assert.doesNotMatch(await page.locator('svg:visible').first().textContent(), /→/)
  })
}

function dataOf(html) {
  const root = fromHtml(html, { fragment: true }).children.find((e) => e.tagName === 'figure')
  const elements = root.children.filter((e) => e.type === 'element')
  const scripts = elements.filter((e) => e.tagName === 'script')
  assert.equal(scripts.length, 1)
  const [script] = scripts
  assert.equal(elements[elements.indexOf(script) - 1]?.tagName, 'figcaption')
  assert.equal(script.properties.type, 'application/json')
  assert.ok('dataRelayPlan' in script.properties)
  return JSON.parse(script.children[0].value)
}

const today = { first: '2027-01-04', last: '2027-02-15', wide: [384, 1063], compact: [12, 308] }

test('the plan script has both scales and all four changed tasks, even the one with no figure', () => {
  assert.deepEqual(dataOf(linked()), {
    version: 1, title: 'Checkout rebuild', path: 'plan', today,
    tasks: [
      {
        id: 'retries', name: 'Retry failed charges', when: '4 to 8 January', view: 'shop',
        parts: [{ id: 'payments', name: 'Payments' }], paths: ['shop.payments'],
      },
      {
        id: 'provider', name: 'Move to the new card provider', when: '11 to 22 January', view: 'shop',
        parts: [{ id: 'payments', name: 'Payments' }, { id: 'bank', name: 'Card provider' }],
        paths: ['shop.payments', 'shop.bank'],
      },
      {
        id: 'carts', name: 'Save carts for later', when: '4 to 13 January', view: 'shop',
        parts: [{ id: 'carts', name: 'Carts' }], paths: ['shop.carts'],
      },
      {
        id: 'email', name: 'Email order updates', when: '28 January to 3 February', view: 'mail',
        parts: [{ id: 'orders', name: 'Orders' }, { id: 'sender', name: 'Email' }],
        paths: ['mail.orders', 'mail.sender'],
      },
    ],
  })
})

test('today alone needs a script, with an empty title for Plan, and turning it off needs none', () => {
  const scene = structuredClone(plan.scene)
  scene.title = 'Plan'
  assert.deepEqual(dataOf(value(figure(scene, 'preview'))), {
    version: 1, path: 'diagram', title: '', today, tasks: [],
  })
  scene.plan.today = false
  for (const drawing of Object.values(scene.layouts)) delete drawing.plan.todayY
  assert.doesNotMatch(value(figure(scene, 'preview')), /<script\b/)
})

for (const [reason, options] of [['turned off', { today: false }], ['no year', { without: 'year' }]]) {
  test('the script keeps changed tasks without today (' + reason + ')', async () => {
    const view = structuredClone(linkedPlan.view)
    Object.assign(view.plan, options)
    const data = dataOf(value(figure(await redraw(view), 'preview')))
    assert.equal('today' in data, false)
    assert.deepEqual(data.tasks.map((task) => task.id), ['retries', 'provider', 'carts', 'email'])
  })
}
