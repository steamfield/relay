/** Tags at the edges of a drawing, between the ends of a link, on paper, and after the visit. */
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { document as read } from './fixtures.mjs'
import { article, follow, open, settled } from './gantt-page.mjs'

const long = read('Examples/plan-long')
const to = (paths) => article(long.replace('retries shop.payments', 'retries ' + paths))
const tags = (page) => page.locator('[data-relay-path=shop] .relay-map .relay-tag')
const boxes = (locator) => locator.evaluateAll((found) => found.map((el) => el.getBoundingClientRect().toJSON()))
const drawing = (page) => page.locator('[data-relay-path=shop] .relay-map svg[data-layout]:visible')
/** On a phone a story shows one step or the whole map, and an arrival can open either. */
async function show(page, whole) {
  const scope = page.locator('[data-relay-path=shop] .relay-scope:visible')
  if (await scope.getAttribute('aria-pressed') !== String(whole)) await scope.click()
}
const meet = (a, b) => a.left < b.right && a.right > b.left && a.top < b.bottom && a.bottom > b.top

test('a tag above the first part shows in full and moves nothing on the page', async (t) => {
  const page = await open(t, await to('shop.checkout'), { column: 328 })
  await follow(page, 'retries')
  await show(page, false)
  await settled(page)
  await tags(page).evaluate((el) => el.scrollIntoView({ block: 'center', behavior: 'instant' }))
  const { tag, map, above } = await tags(page).evaluate((el) => {
    // Ask what is drawn there. The tag lets the pointer through, so give it back for the question.
    el.style.pointerEvents = 'auto'
    const tag = el.getBoundingClientRect()
    const map = el.parentElement.getBoundingClientRect()
    return { tag: tag.top, map: map.top, above: document.elementFromPoint(tag.right - 20, tag.top + 1) === el }
  })
  assert.ok(tag < map - 2, 'the tag reaches above the map')
  assert.ok(above, 'its top edge is cut off')
  const before = (await boxes(drawing(page)))[0].top
  await tags(page).evaluate((el) => el.parentElement.classList.remove('relay-roomy'))
  assert.equal((await boxes(drawing(page)))[0].top, before)
})

/** Opens three participants on a phone at the second message, where the names are pinned above the drawing. */
async function pinned(t, path) {
  const page = await open(t, await article([
    '```mermaid', 'gantt', '%%@relay 1', '%%@view plan', '%%@changes update ' + path,
    'Update :update, 2027-01-04, 5d', '```', '```mermaid', 'sequenceDiagram', '%%@relay 1', '%%@view shop "Shop"',
    'orders->>payments: Charge', 'payments->>bank: Ask', '```', '',
  ].join('\n')), { column: 328 })
  await follow(page, 'update')
  await page.getByRole('button', { name: 'Next step', exact: true }).click()
  await page.locator('[data-relay-path=shop] [data-pin=bank]').waitFor()
  await settled(page)
  return page
}

test('a tag on a pinned name covers no name and reaches over no other one', async (t) => {
  const page = await pinned(t, 'shop.payments')
  const [tag] = await boxes(tags(page))
  const [, , bank] = await boxes(page.locator('[data-pin]'))
  assert.ok(!meet(tag, bank), 'the tag reaches over the next name')
  const words = await page.locator('[data-pin]').evaluateAll((pins) => pins.flatMap((pin) => {
    const text = document.createRange()
    text.selectNodeContents(pin)
    return [...text.getClientRects()].map((box) => box.toJSON())
  }))
  assert.deepEqual(words.filter((word) => meet(word, tag)), [])
})

test('a tag on the last name of a step on a phone adds nothing to scroll', async (t) => {
  const page = await pinned(t, 'shop.bank')
  const [tag] = await boxes(tags(page))
  const [name] = await boxes(page.locator('[data-pin=bank]'))
  // The column goes from 16 to 344.
  assert.ok(name.right + 14 > 344, 'the first place would reach past the column')
  assert.ok(tag.right <= 344, `the tag ends at ${tag.right}`)
  const extra = await page.evaluate(() => {
    const map = document.querySelector('[data-relay-path=shop] .relay-map')
    return [map.scrollWidth - map.clientWidth, document.documentElement.scrollWidth - innerWidth]
  })
  assert.deepEqual(extra, [0, 0])
})

test('a tag goes between the two ends of a link when there is no other room', async (t) => {
  const page = await open(t, await to('shop.orders'), { column: 328 })
  await follow(page, 'retries')
  await show(page, false)
  const [tag] = await boxes(tags(page))
  const [seen] = await boxes(drawing(page))
  const marks = await boxes(drawing(page).locator('text, [data-terminal] *'))
  const covered = marks.filter((mark) => mark.width && meet(mark, seen) && meet(mark, tag))
  assert.deepEqual(covered, [])
  assert.ok(tag.top >= seen.top - 14 && tag.bottom <= seen.bottom)
})

test('tags stay off paper', async (t) => {
  const page = await open(t, await article(read('Examples/plan')))
  await follow(page, 'provider')
  assert.equal(await tags(page).filter({ visible: true }).count(), 2)
  await page.emulateMedia({ media: 'print' })
  assert.equal(await tags(page).filter({ visible: true }).count(), 0)
})

test('nothing of a tag is left once the article is taken down', async (t) => {
  const page = await open(t, await article(read('Examples/plan')))
  await follow(page, 'provider')
  assert.equal(await page.locator('.relay-tag').count(), 2)
  await page.evaluate(() => articles[0].destroy())
  await page.setViewportSize({ width: 360, height: 800 })
  await settled(page)
  assert.equal(await page.locator('.relay-tag, .relay-roomy').count(), 0)
})

test('a story that is drawn again after another task was followed has no tag of the first', async (t) => {
  const page = await open(t, await to('shop'))
  await follow(page, 'provider')
  assert.equal(await tags(page).count(), 2)
  await follow(page, 'retries')
  await page.setViewportSize({ width: 360, height: 800 })
  await settled(page)
  await show(page, true)
  assert.equal(await drawing(page).locator(':is([data-node=payments], [data-node=bank]) .face').count(), 2)
  assert.equal(await tags(page).count(), 0)
})
