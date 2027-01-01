/** What the pointer and the keyboard show on a part that opens, and where it is when the page is zoomed. */
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { prepareDocument } from '@steamfield/relay/publish'
import { document as read, value } from './fixtures.mjs'
import { article, follow, mount, open, settled, system, task } from './gantt-page.mjs'

const fence = (...lines) => ['```mermaid', ...lines, '```', ''].join('\n')
const inside = (path) => fence('flowchart LR', 'one --> two', '%%@relay 1', '%%@view ' + path)
const shop = [
  fence('flowchart LR', 'subgraph desk[Front desk]', 'till[Till]', 'end', 'till --> stock[(Stock)] --> files@{ shape: docs, label: "Pages" }',
    '%%@relay 1', '%%@view shop "Shop"'),
  ...['desk', 'till', 'stock', 'files'].map((id) => inside('shop.' + id)),
].join('\n')
const themes = ['switchboard', 'press', 'blueprint', 'transit', 'blocks']

const opener = (page, name) => page.getByRole('button', { name: 'Explore ' + name, exact: true })
const sheets = (page) => page.locator('.relay-under')
/** Playwright's own box of a shape has the outline too, and a button is as large as the face. */
const boxOf = (locator) => locator.evaluate((element) => element.getBoundingClientRect().toJSON())
/** Zooms the column the way Playground zooms its preview. */
const zoomed = async (t, html, zoom, options) => {
  const page = await open(t, html, { ...options, mount: false })
  await page.evaluate((zoom) => (document.querySelector('main').style.zoom = zoom), zoom)
  await mount(page)
  await settled(page)
  return page
}
/** The browser rounds to parts of a pixel, and a zoomed page to other parts than its drawing. */
const within = (actual, expected, slack = 1) =>
  assert.ok(Math.abs(actual - expected) <= slack, `${actual} isn’t within ${slack} of ${expected}`)
function covers(over, under) {
  for (const side of ['x', 'y', 'width', 'height']) within(over[side], under[side])
}

/** The color the reader sees at a place in the window. */
async function colorAt(page, x, y) {
  const shot = await page.screenshot({ clip: { x: Math.floor(x), y: Math.floor(y), width: 1, height: 1 } })
  return page.evaluate(async (data) => {
    const image = new Image()
    image.src = 'data:image/png;base64,' + data
    await image.decode()
    const context = new OffscreenCanvas(1, 1).getContext('2d')
    context.drawImage(image, 0, 0)
    const [r, g, b] = context.getImageData(0, 0, 1, 1).data
    return `rgb(${r}, ${g}, ${b})`
  }, shot.toString('base64'))
}

for (const theme of themes)
  test(`a sheet in the shape of the part slips out from under it in ${theme}, light and dark`, async (t) => {
    const { roots } = value(await prepareDocument(shop, { instanceId: 'doc', theme }))
    const html = '<main>' + roots.map((root) => root.html).join('') + '</main>'
    for (const colorScheme of ['light', 'dark']) {
      const page = await open(t, html, { colorScheme })
      for (const [name, id] of [['Till', 'till'], ['Stock', 'stock'], ['Pages', 'files']]) {
        const part = task(page, id)
        const words = await part.textContent()
        await opener(page, name).hover()
        await sheets(page).waitFor()
        const seen = await sheets(page).evaluate((sheet, id) => {
          const part = [...document.querySelectorAll(`[data-node="${id}"]`)].find((one) => one.getClientRects().length)
          const face = part.querySelector('.face')
          const [a, b] = [sheet.getBoundingClientRect(), face.getBoundingClientRect()]
          const probe = document.createElement('i')
          probe.style.color = 'var(--relay-action)'
          part.closest('.relay-map').append(probe)
          const action = getComputedStyle(probe).color
          probe.remove()
          const link = part.parentElement.querySelector('[data-route]')
          return {
            shape: sheet.tagName === face.tagName && sheet.getAttribute('d') === face.getAttribute('d'),
            action,
            left: a.left,
            bottom: a.bottom,
            under: !!(sheet.compareDocumentPosition(link) & Node.DOCUMENT_POSITION_FOLLOWING),
            by: [a.right - b.right, a.bottom - b.bottom],
            size: [a.width - b.width, a.height - b.height],
          }
        }, id)
        assert.deepEqual([seen.shape, seen.under], [true, true], `${id} in ${colorScheme}`)
        for (const size of seen.size) within(size, 0)
        for (const by of seen.by) assert.ok(by >= 3 && by <= 11, `${id} in ${colorScheme} reaches ${by} px`)
        // Past the color, the side or the heavy outline of the part. A curved bottom is lowest in the middle.
        if (id !== 'stock')
          assert.equal(await colorAt(page, seen.left + 30, seen.bottom - 1.5), seen.action, `${id} in ${colorScheme}`)
        assert.equal(await part.textContent(), words)
      }
      await page.mouse.move(2, 2)
      await sheets(page).waitFor({ state: 'detached' })
    }
  })

test('pointing at the heading of a group underlines it, and at a part nothing but the sheet changes', async (t) => {
  const page = await open(t, await article(shop))
  const heading = page.locator('[data-layout]:visible [data-group=desk] > text').first()
  const line = () => heading.evaluate((text) => getComputedStyle(text).textDecorationLine)
  assert.equal(await line(), 'none')
  await opener(page, 'Front desk').hover()
  await page.locator('[data-group][data-lifted]').waitFor()
  assert.equal(await line(), 'underline')
  await opener(page, 'Till').hover()
  assert.equal(await line(), 'none')
  const button = await opener(page, 'Till').evaluate((button) => {
    const { backgroundColor, outlineStyle } = getComputedStyle(button)
    return [backgroundColor, outlineStyle]
  })
  assert.deepEqual(button, ['rgba(0, 0, 0, 0)', 'none'])
})

test('a task of a plan underlines what is inside it, and its bar stays as it was', async (t) => {
  const page = await open(t, await article(
    fence('gantt', '%%@relay 1', '%%@view plan "Plan"', 'Paint the hall :walls, 2027-01-04, 5d') + inside('plan.walls')))
  const lines = () => task(page, 'walls').locator('text').evaluateAll((all) =>
    all.filter((text) => getComputedStyle(text).textDecorationLine === 'underline').map((text) => text.textContent))
  assert.deepEqual(await lines(), [])
  await opener(page, 'Paint the hall').hover()
  await page.locator('[data-lifted]').waitFor()
  assert.deepEqual(await lines(), ['2 inside'])
  assert.equal(await sheets(page).count(), 0)
})

test('the sheet of a faded part doesn’t show through it', async (t) => {
  const page = await open(t, await article(
    fence('flowchart LR', 'a --> b --> c', '%%@relay 1', '%%@view shop "Shop"') + inside('shop.c')))
  await page.locator('.relay-map[data-tracing], .relay-map[aria-keyshortcuts]').first().waitFor()
  await task(page, 'a').click()
  await page.locator('[data-layout]:visible [data-node=c][data-dim]').waitFor()
  await opener(page, 'c').hover()
  assert.equal(await sheets(page).evaluate((sheet) => sheet.parentElement.dataset.node), 'c')
})

test('a part that opens leaves its sheet behind, and it has none on the way back', async (t) => {
  const page = await open(t, await article(shop), { reducedMotion: 'no-preference' })
  await opener(page, 'Stock').click()
  assert.equal(await sheets(page).count(), 0)
  await page.locator('.relay-camera').waitFor({ state: 'detached' })
  await page.mouse.move(2, 2)
  await page.getByRole('button', { name: 'Back to Shop' }).click()
  await opener(page, 'Stock').waitFor()
  assert.equal(await sheets(page).count(), 0)
})

test('the keyboard has a ring around the part, without the sheet', async (t) => {
  const page = await open(t, await article(shop))
  await page.keyboard.press('Tab')
  await opener(page, 'Till').focus()
  const ring = await opener(page, 'Till').evaluate((button) => {
    const { outlineStyle, outlineWidth } = getComputedStyle(button)
    return [outlineStyle, outlineWidth]
  })
  assert.deepEqual(ring, ['solid', '2px'])
  assert.equal(await sheets(page).count(), 0)
})

test('the sheet stays while a story draws its next step', async (t) => {
  const page = await open(t, await article(read('Examples/shop')))
  const button = opener(page, 'Orders')
  await button.hover()
  await sheets(page).waitFor()
  await sheets(page).evaluate((sheet) => (sheet.dataset.first = ''))
  await page.evaluate(() => {
    const next = [...document.querySelectorAll('.relay-controls button')].find((one) => one.textContent === 'Paid')
    next.click()
  })
  await page.waitForFunction(() => {
    const all = document.querySelectorAll('.relay-under')
    return all.length === 1 && !('first' in all[0].dataset)
  })
})

for (const zoom of [0.6, 1, 1.7]) {
  test(`at ${zoom * 100}% a part is opened by the button exactly over it`, async (t) => {
    const page = await zoomed(t, await article(shop), zoom)
    for (const [name, id] of [['Till', 'till'], ['Stock', 'stock']])
      covers(await boxOf(opener(page, name)), await boxOf(task(page, id).locator('.face')))
  })

  test(`at ${zoom * 100}% the link of a task is over its row`, async (t) => {
    const page = await zoomed(t, await article(read('Examples/plan')), zoom)
    const rows = await page.evaluate(() =>
      [...document.querySelectorAll('.relay-row:not([hidden])')].map((row) => {
        const name = CSS.escape(row.dataset.task)
        const ring = [...document.querySelectorAll(`a[data-task="${name}"] .relay-ring`)]
          .find((one) => one.getClientRects().length)
        return [row, ring].map((one) => one.getBoundingClientRect().toJSON())
      }))
    assert.ok(rows.length)
    for (const [row, ring] of rows) covers(row, ring)
  })

  test(`at ${zoom * 100}% a changed part has its tag at its corner`, async (t) => {
    const page = await zoomed(t, await article(
      fence('gantt', '%%@relay 1', '%%@view plan', '%%@changes update shop.b', 'Update :update, 2027-01-04, 5d') +
      fence('flowchart LR', 'a --> b --> c', '%%@relay 1', '%%@view shop "Shop"')), zoom)
    await follow(page, 'update')
    await settled(page)
    const tag = await boxOf(page.locator('.relay-tag'))
    const part = await boxOf(system(page, 'Shop').locator('[data-layout]:visible [data-node=b] .face'))
    within((tag.x + tag.width - part.x - part.width) / zoom, 14, 1)
    within((part.y - tag.y) / zoom, 13, 1)
  })

  test(`at ${zoom * 100}% a part opens from where it is`, async (t) => {
    // Tall enough for the whole diagram, so opening a part doesn't scroll the page.
    const page = await zoomed(t, await article(shop), zoom, { reducedMotion: 'no-preference', height: 1600 })
    // The camera is a file of its own. A view opened before it arrives changes at once.
    await page.waitForLoadState('networkidle')
    await task(page, 'stock').evaluate((part) => part.scrollIntoView({ block: 'center', behavior: 'instant' }))
    const moved = await page.evaluate(() => {
      const root = document.querySelector('[data-relay-active]')
      const drawing = [...root.querySelectorAll('.relay-map > svg')].find((one) => one.getClientRects().length)
      const before = drawing.getBoundingClientRect().toJSON()
      root.querySelector('.relay-enter[value=stock]').click()
      const layer = root.querySelector('.relay-camera .relay-parent')
      for (const animation of layer.getAnimations()) {
        animation.pause()
        animation.currentTime = 0
      }
      return [before, layer.querySelector('svg').getBoundingClientRect().toJSON()]
    })
    covers(moved[1], moved[0])
  })
}
