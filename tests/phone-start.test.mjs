/** Where a drawing that is wider than a phone opens, and that it stays where its reader scrolls it. */
import assert from 'node:assert/strict'
import { after, before, test } from 'node:test'
import { build } from 'esbuild'
import { chromium } from 'playwright-core'
import { compile, renderFigure } from '@steamfield/relay'
import { prepareDocument } from '@steamfield/relay/publish'
import { webServer } from '../scripts/web/server.mjs'
import { value } from './fixtures.mjs'
import { open as openSplit } from './sequence-page.mjs'

let browser, player, explorer
const css = ['figure', 'interactive'].map((name) => new URL(import.meta.resolve(`@steamfield/relay/${name}.css`)).pathname)
const bundle = async (name) => {
  const { outputFiles } = await build({
    entryPoints: ['@steamfield/relay/' + name], bundle: true, write: false, format: 'iife', globalName: 'relay',
  })
  return outputFiles[0].text
}
before(async () => {
  browser = await chromium.launch()
  player = await bundle('player')
  explorer = await bundle('explorer')
})
after(async () => browser?.close())

/** Questions with two answers each. The first one, q0, is far from the left edge. */
function tree(parts, prefix = 'q') {
  const names = Array.from({ length: parts }, (_, i) => {
    const isAnswer = i * 2 + 1 >= parts
    return prefix + i + (isAnswer ? `[Answer ${i}]` : `{Question ${i}?}`)
  })
  const links = names.slice(1).map((_, i) => `${prefix}${i >> 1} -->|${i % 2 ? 'no' : 'yes'}| ${prefix}${i + 1}`)
  return [...names, ...links].join('\n')
}
const story = `%%@relay 1
%%@step first "The first question"
%%@send q0 -> q1
%%@step later "A question further on"
%%@send q5 -> q11`
const flowchart = (...lines) => ['flowchart TD', ...lines].join('\n')
const withStory = flowchart(tree(24), story)

async function open(t, html, script, width = 390) {
  const page = await browser.newPage({ viewport: { width, height: 844 }, reducedMotion: 'no-preference' })
  t.after(() => page.close())
  page.setDefaultTimeout(5000)
  await page.setContent('<style>body{margin:16px}</style>' + html)
  for (const path of css) await page.addStyleTag({ path })
  await page.addScriptTag({ content: script })
  return page
}

/** Mounts one figure with the player alone. */
async function play(t, source, width) {
  const html = value(renderFigure(value(await compile(source)), { instanceId: 'tree' }))
  const page = await open(t, html, player, width)
  await page.evaluate(() => (window.controller = relay.mount(document.querySelector('figure')).value))
  return page
}

/** Mounts connected views, and opens one of them. */
async function explore(t, views, path) {
  const text = views.map((view) => '```mermaid\n' + view + '\n```').join('\n\n')
  const { roots } = value(await prepareDocument(text, { instanceId: 'views', strict: true }))
  const page = await open(t, roots[0].html, explorer)
  await page.evaluate((path) => {
    window.controller = relay.mountExplorer(document.querySelector('section'), { path }).value
  }, path)
  return page
}

const map = (page) => page.locator('.relay-map:visible')
const scrolled = (page) => map(page).evaluate((el) => el.scrollLeft)
/** Whether the whole box of a part is inside the map, from side to side. */
const inSight = (page, id) =>
  map(page).evaluate((el, id) => {
    const area = el.getBoundingClientRect()
    const box = [...el.querySelectorAll(`[data-node="${id}"] .face`)]
      .map((face) => face.getBoundingClientRect())
      .find((face) => face.width)
    return box.left >= area.left && box.right <= area.right
  }, id)
/** Waits until a drawing overflows its map and shows a part. */
async function waitInSight(page, id) {
  await page.waitForFunction((id) => {
    const el = [...document.querySelectorAll('.relay-map')].find((map) => map.clientWidth)
    if (!el || el.scrollWidth <= el.clientWidth) return false
    const area = el.getBoundingClientRect()
    return [...el.querySelectorAll(`[data-node="${id}"] .face`)].some((face) => {
      const box = face.getBoundingClientRect()
      return box.width && box.left >= area.left && box.right <= area.right
    })
  }, id)
}

test('a wide flowchart opens at its first part, with a story and without one', async (t) => {
  for (const source of [withStory, flowchart(tree(24))]) {
    const page = await play(t, source)
    assert.ok(await scrolled(page) > 0)
    assert.ok(await inSight(page, 'q0'))
  }
})

test('a wide flowchart with a story opens at its first part when a link leads back to it', async (t) => {
  const page = await play(t, flowchart(tree(24), 'q23 --> q0', story))
  assert.ok(await inSight(page, 'q0'))
})

test('a story whose still is a later step opens at the parts of that step', async (t) => {
  const page = await play(t, withStory.replace('%%@relay 1', '%%@relay 1\n%%@poster later'))
  assert.ok(await page.getByRole('button', { name: /^Show full map/ }).isVisible())
  assert.ok(await inSight(page, 'q5'))
})

test('a story with two starts too far apart for a phone opens at one of them', async (t) => {
  const both = '%%@relay 1\n%%@step first "Both ask"\n%%@send q0 -> q1\n%%@send r0 -> r1'
  const page = await play(t, flowchart(tree(12), tree(12, 'r'), both))
  assert.ok(await inSight(page, 'q0'))
})

test('a reader who scrolls before playing a story stays there through its steps', async (t) => {
  const page = await play(t, withStory)
  await map(page).evaluate((el) => (el.scrollLeft = 40))
  await page.getByRole('button', { name: 'Play from start' }).click()
  await page.getByText(/^Playing · Step 2 of 2$/).waitFor({ timeout: 15000 })
  assert.equal(await scrolled(page), 40)
  await page.getByRole('button', { name: 'Previous step' }).click()
  await page.getByText(/^Playing · Step 1 of 2$/).waitFor()
  await page.getByRole('button', { name: /^Show full map/ }).click()
  assert.equal(await scrolled(page), 40)
})

test('a story opens at its first part when its column becomes too narrow for it', async (t) => {
  const page = await play(t, withStory, 1600)
  assert.equal(await scrolled(page), 0)
  await page.setViewportSize({ width: 390, height: 844 })
  await waitInSight(page, 'q0')
  await map(page).evaluate((el) => (el.scrollLeft = 40))
  await page.evaluate(() => {
    document.querySelector('figure').addEventListener('relay-draw', () => (window.redrawn = true), { once: true })
  })
  await page.setViewportSize({ width: 360, height: 844 })
  await page.waitForFunction(() => window.redrawn)
  assert.equal(await scrolled(page), 40)
})

test('connected views with stories open at their first part, and keep the reader’s place on return', async (t) => {
  const named = (view) => withStory.replace('%%@relay 1', '%%@relay 1\n%%@view ' + view)
  const page = await explore(t, [named('shop "Shop"'), named('shop.q23')], 'shop.q23')
  assert.ok(await inSight(page, 'q0'), 'the view a page opens')
  await page.getByRole('button', { name: 'Back to Shop' }).click()
  assert.ok(await inSight(page, 'q0'), 'the view it leads back to')
  await map(page).evaluate((el) => (el.scrollLeft = 40))
  await page.evaluate(() => controller.open('shop.q23'))
  assert.ok(await inSight(page, 'q0'))
  await page.evaluate(() => controller.open('shop'))
  assert.equal(await scrolled(page), 40)
})

test('Read opens a story at its first part', async (t) => {
  const web = webServer()
  await new Promise((resolve) => web.listen(0, '127.0.0.1', resolve))
  t.after(() => web.close())
  const page = await browser.newPage({ viewport: { width: 390, height: 844 } })
  t.after(() => page.close())
  await page.goto(`http://127.0.0.1:${web.address().port}/relay/#read`)
  const text = '# Questions\n\n```mermaid\n' + withStory + '\n```\n'
  await page.locator('#file').setInputFiles({ name: 'tree.md', mimeType: 'text/markdown', buffer: Buffer.from(text) })
  await page.locator('[data-node="q23"]').first().waitFor({ state: 'attached' })
  await waitInSight(page, 'q0')
})

test('a wide sequence opens at the message its still shows, wherever its first participant is', async (t) => {
  const names = ['Shop', 'Orders', 'Stock', 'Cards', 'Email', 'Packing', 'Shipping']
  const lines = names.slice(1).map((name, i) => `  ${names[i]}->>${name}: Hello`)
  const start = ['sequenceDiagram', '  %%@relay 1', '  %%@poster message-6']
  const source = [...start, ...names.map((name) => '  participant ' + name), ...lines].join('\n')
  const html = value(renderFigure(value(await compile(source)), { instanceId: 'qa' }))
  const page = await openSplit(t, { width: 390, html })
  await map(page).locator('.relay-name', { hasText: 'Shipping' }).waitFor()
  const [left, end] = await map(page).evaluate((el) => [el.scrollLeft, el.scrollWidth - el.clientWidth])
  assert.ok(end > 0)
  assert.ok(left > end / 2, `scrolled to ${left} of ${end}`)
})

/** Shows one figure on a page that runs no script of its own. */
async function still(t, source, width) {
  const html = value(renderFigure(value(await compile(source)), { instanceId: 'tree' }))
  return open(t, html, ';', width)
}

test('a wide flowchart opens at its first part without a script, and stays where a reader scrolls it', async (t) => {
  for (const source of [withStory, flowchart(tree(24))]) {
    const page = await still(t, source)
    await waitInSight(page, 'q0')
    await map(page).evaluate((el) => (el.scrollLeft = 40))
    await page.setViewportSize({ width: 360, height: 844 })
    assert.equal(await scrolled(page), 40)
  }
})

test('without a script, the place where a phone opens a flowchart leaves a wide page as it is', async (t) => {
  const page = await still(t, flowchart(tree(24)), 1600)
  assert.equal(await scrolled(page), 0)
  const marks = await page.locator('.relay-map').evaluate((el) => [el.scrollWidth, el.clientWidth])
  assert.equal(marks[0], marks[1])
})

test('only a flowchart that is wider than a phone says where to open', async () => {
  const start = async (source) =>
    /--relay-start/.test(value(renderFigure(value(await compile(source)), { instanceId: 'a' })))
  assert.equal(await start(flowchart(tree(24))), true)
  assert.equal(await start(flowchart('a --> b')), false)
  assert.equal(await start('sequenceDiagram\n' + Array.from({ length: 8 }, (_, i) => `a${i}->>a${i + 1}: Hi`).join('\n')), false)
})
