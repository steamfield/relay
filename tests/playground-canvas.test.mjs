/** Hiding the source, choosing the size of the preview, moving around in it, and saving either size. */
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { after, before, test } from 'node:test'
import { chromium } from 'playwright-core'
import { webServer } from '../scripts/web/server.mjs'

const server = webServer()
let browser, url
before(async () => {
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve))
  url = 'http://127.0.0.1:' + server.address().port + '/relay/'
  browser = await chromium.launch()
})
after(async () => {
  await browser?.close()
  await new Promise((resolve) => server.close(resolve))
})

const ready = (page, state = 'ready') =>
  page.locator(`[data-pg=status][data-state=${state}]`).waitFor({ state: 'attached' })
const button = (page, name) => page.getByRole('button', { name, exact: true })
const source = (page) => page.getByLabel('Diagram source')
const layout = (page) => page.locator('[data-pg=article] .relay-map svg[data-layout]:visible').first().getAttribute('data-layout')
const showsLayout = (page, name) =>
  page.locator(`[data-pg=article] .relay-map svg[data-layout=${name}]:visible`).first().waitFor()
const canvas = (page) => page.locator('[data-pg=canvas]')

/** A laptop, where the pane beside the source is too narrow for the desktop drawing. */
async function open(t, width = 1366) {
  const page = await browser.newPage({ viewport: { width, height: 768 } })
  const errors = []
  page.on('pageerror', (error) => errors.push(error.message))
  t.after(async () => {
    await page.close()
    assert.deepEqual(errors, [])
  })
  page.setDefaultTimeout(7500)
  await page.goto(url)
  await ready(page)
  return page
}

test('hiding the source gives the preview the window, and lasts until it is shown again', async (t) => {
  const page = await open(t)
  await showsLayout(page, 'compact')
  await button(page, 'Hide source').click()
  await showsLayout(page, 'wide')
  assert.equal(await source(page).isVisible(), false)
  assert.equal((await canvas(page).boundingBox()).width, 1366)
  await page.reload()
  await ready(page)
  assert.equal(await source(page).isVisible(), false)
  await button(page, 'Show source').click()
  assert.equal(await source(page).isVisible(), true)
  await page.reload()
  await ready(page)
  assert.equal(await source(page).isVisible(), true)
})

test('editing one view shows the hidden source', async (t) => {
  const page = await open(t)
  await button(page, 'Hide source').click()
  await button(page, 'Edit this view').click()
  await source(page).waitFor()
  await source(page).fill('flowchart LR\n  shop[Shop --> bank[Bank]')
  await ready(page, 'error')
  assert.equal(await source(page).isVisible(), true)
})

test('the desktop size fits the pane beside the source, and the phone size fits a wide window', async (t) => {
  const page = await open(t)
  await button(page, 'Desktop').click()
  await showsLayout(page, 'wide')
  const pane = await canvas(page).boundingBox()
  const drawing = await page.locator('[data-pg=article] .relay-map svg[data-layout=wide]:visible').first().boundingBox()
  assert.ok(drawing.x >= pane.x && drawing.x + drawing.width <= pane.x + pane.width)
  assert.equal(await canvas(page).evaluate((el) => el.scrollWidth > el.clientWidth), false)

  await button(page, 'Hide source').click()
  await button(page, 'Phone').click()
  await showsLayout(page, 'compact')
  assert.equal(await button(page, 'Phone').getAttribute('aria-pressed'), 'true')
  await page.reload()
  await ready(page)
  await showsLayout(page, 'compact')
  await button(page, 'Auto').click()
  await showsLayout(page, 'wide')
})

test('a phone can look at the desktop size', async (t) => {
  const page = await open(t, 390)
  await button(page, 'Preview').click()
  await showsLayout(page, 'compact')
  await button(page, 'Desktop').click()
  await showsLayout(page, 'wide')
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth), false)
})

test('zooming with the wheel keeps the point under the pointer, and dragging moves the sheet', async (t) => {
  const page = await open(t)
  await button(page, 'Desktop').click()
  await showsLayout(page, 'wide')
  const part = page.locator('[data-pg=article] svg[data-layout=wide]:visible [data-node=payments]').first()
  const middle = async () => {
    const { x, y, width, height } = await part.boundingBox()
    return { x: x + width / 2, y: y + height / 2, width }
  }
  const start = await middle()
  // A wheel event has whole pixels, so point at one.
  const x = Math.floor(start.x)
  await page.mouse.move(x, start.y)
  await page.keyboard.down('Control')
  for (let i = 0; i < 4; i++) await page.mouse.wheel(0, -40)
  await page.keyboard.up('Control')
  await page.waitForFunction((width) =>
    document.querySelector('[data-pg=article] svg[data-layout=wide] [data-node=payments]').getBoundingClientRect().width > width * 1.5,
  start.width)
  const zoomed = await middle()
  const expected = x + (start.x - x) * (zoomed.width / start.width)
  assert.ok(Math.abs(zoomed.x - expected) < 2, `moved ${zoomed.x - expected} px`)

  await page.mouse.down()
  await page.mouse.move(x - 60, start.y, { steps: 4 })
  await page.mouse.up()
  const dragged = await middle()
  assert.ok(Math.abs(dragged.x - (zoomed.x - 60)) < 2, `dragged ${dragged.x - zoomed.x} px`)
  // The part opens a diagram on a click. Dragging it isn't one.
  assert.equal(await page.locator('[data-pg=still]').innerText().then((text) => text.startsWith('shop ·')), true)

  await page.locator('[data-pg=zoomFit]').click()
  assert.ok(Math.abs((await middle()).width - start.width) < 1)
})

test('the next arrow is never on a line of its own on a phone', async (t) => {
  for (const width of [320, 375]) {
    const page = await open(t, width)
    await showsLayout(page, 'compact')
    const next = await button(page, 'Next step').boundingBox()
    const steps = await page.locator('.relay-steps:visible .relay-stop').evaluateAll((stops) =>
      stops.map((stop) => stop.getBoundingClientRect().toJSON()),
    )
    const last = steps.at(-1)
    assert.ok(Math.abs(last.y + last.height / 2 - (next.y + next.height / 2)) < 4, `${width} px`)
    assert.ok(next.x >= last.right, `${width} px: the arrow covers a step`)
    assert.ok(next.x + next.width <= width, `${width} px: the arrow is cut off`)
  }
})

test('every icon in the toolbars is drawn at the same size', async (t) => {
  const page = await open(t)
  const scales = await page.locator('.pg-bar button svg:visible').evaluateAll((icons) =>
    icons.map((icon) => Math.round(icon.getScreenCTM().a * 20)),
  )
  assert.ok(scales.length > 2)
  assert.deepEqual([...new Set(scales)], [17])
})

test('either size can be saved whatever is on screen', async (t) => {
  const page = await open(t)
  assert.equal(await layout(page), 'compact')
  const saved = async (name, count = 1) => {
    const files = []
    const all = Promise.withResolvers()
    const listen = (file) => files.push(file.suggestedFilename()) === count && all.resolve()
    page.on('download', listen)
    await button(page, 'Choose a size to download').click()
    await page.getByRole('group', { name: 'Download SVG' }).getByRole('button', { name }).click()
    await all.promise
    page.off('download', listen)
    return files
  }
  assert.deepEqual(await saved(/^Desktop/), ['shop-poster-light-wide.svg'])
  assert.deepEqual(await saved(/^Phone/), ['shop-poster-light-compact.svg'])
  assert.deepEqual(await saved(/^Both sizes/, 2), ['shop-poster-light-wide.svg', 'shop-poster-light-compact.svg'])
  await button(page, 'Desktop').click()
  await showsLayout(page, 'wide')
  const [file] = await Promise.all([page.waitForEvent('download'), button(page, 'Download SVG').click()])
  assert.equal(file.suggestedFilename(), 'shop-poster-light-wide.svg')
})

test('exports distinguish unnamed views by fence line and keep the selected drawing', async (t) => {
  const page = await open(t)
  await source(page).fill('~~~mermaid\nflowchart LR\nNorth --> South\n~~~\n\n~~~mermaid\nflowchart LR\nWest --> East\n~~~')
  const contents = page.getByLabel('Preview contents')
  for (const [line, part, size, layout] of [[6, 'West', 'Phone', 'compact'], [1, 'North', 'Desktop', 'wide']]) {
    await button(page, size).click()
    await contents.selectOption({ label: 'Line ' + line + ' · diagram' })
    await page.getByText(`diagram · line ${line} · Static · light · ${layout}`).waitFor()
    const [file] = await Promise.all([page.waitForEvent('download'), button(page, 'Download SVG').click()])
    assert.equal(file.suggestedFilename(), `diagram-line-${line}-poster-light-${layout}.svg`)
    assert.ok((await readFile(await file.path(), 'utf8')).includes(part))
  }
})
