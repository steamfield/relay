/** What a reader sees on the parts a task changes. */
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { place } from '../dist/player/gantt-tags.js'
import { document as read } from './fixtures.mjs'
import { article, follow, open, reader, settled } from './gantt-page.mjs'

const short = read('Examples/plan')
const long = read('Examples/plan-long')
const fence = (...lines) => ['```mermaid', ...lines, '```', ''].join('\n')
const shop = ['%%@relay 1', '%%@view shop "Shop"']
const change = (paths, ...drawing) => article(
  fence('gantt', '%%@relay 1', '%%@view plan', '%%@changes update ' + paths, 'Update :update, 2027-01-04, 5d')
  + fence(...drawing),
)
const group = ['flowchart LR', 'subgraph office[Back office]', 'a --> b', 'end', ...shop]
const messages = ['sequenceDiagram', ...shop, 'a->>b: First', 'b->>c: Next', 'c->>d: Send',
  'd->>e: Wait', 'e->>f: End']
const drawings = [
  ['group', await change('shop.office', ...group), 'office'],
  ['flowchart', await change('shop.b', 'flowchart LR', 'a --> b --> c', ...shop), 'b'],
  ['state', await change('shop.paid', 'stateDiagram-v2', '[*] --> paid', 'paid --> sent', ...shop), 'paid'],
  ['sequence', await change('shop.b', ...messages), 'b'],
  ['table', await change('shop.ORDER', 'erDiagram', 'ORDER ||--o{ LINE : has', ...shop), 'ORDER'],
  ['class', await change('shop.Order', 'classDiagram', 'Order --> Line', ...shop), 'Order'],
]

const box = (left, top, right, bottom) => ({ left, top, right, bottom })
const part = box(100, 100, 300, 200)
const size = { w: 82, h: 22 }
// Bounds already include the 14 px allowance above and at the sides.
const bounds = box(0, 0, 400, 300)
const clear = { words: [], ends: [], others: [], bounds }
const corner = box(301, 99, 311, 104)
const above = box(250, 78, 290, 84)
const left = box(90, 98, 105, 105)
const roof = box(0, 0, 400, 110)
const floor = box(0, 190, 400, 300)
const right = box(200, 110, 400, 190)

for (const [rule, obstacles, x, y] of [
  ['the first choice reaches 14 past the right and 13 above', {}, 232, 87],
  ['a word at the corner leaves a place 3 above', { words: [corner] }, 218, 75],
  ['an arrowhead also rules out the corner', { ends: [corner] }, 218, 75],
  ['a neighboring face sends the tag above', { others: [corner] }, 218, 75],
  ['the mirrored corner comes before sliding along the top', { words: [corner], ends: [above] }, 86, 87],
  ['a word just clear of the tag leaves the corner free', { words: [box(315, 90, 340, 110)] }, 232, 87],
  ['the corner can reach the top and right limits', { bounds: box(86, 87, 314, 200) }, 232, 87],
  ['one pixel beyond the right limit sends it above', { bounds: box(86, 75, 313, 200) }, 218, 75],
  ['the left limit itself is allowed', { bounds: box(86, 87, 300, 200) }, 86, 87],
  ['the second pass starts at the corner', { others: [bounds] }, 232, 87],
  ['the second pass still avoids words', { others: [bounds], words: [corner] }, 218, 75],
  ['the second pass still avoids arrowheads', { others: [bounds], ends: [above, corner] }, 86, 87],
  ['no opening at all falls back to the first place', { words: [bounds] }, 232, 87],
]) {
  test(rule, () => {
    assert.deepEqual(place(part, size, { ...clear, ...obstacles }), { x, y })
  })
}

// The plan fixes the order of the sweeps but not their starting offsets. A stop at 260
// leaves room for an 82 px tag starting at 178, or up to 7 px further left on an 8 px grid.
const stop = box(260, 0, 400, 300)
const high = box(0, 99, 400, 110)
const low = box(0, 190, 400, 201)
for (const [rule, words, area] of [
  ['slide along the top before going above', [left, stop], box(171, 79, 178, 100)],
  ['search above before the bottom edge', [high, stop], box(171, 75, 178, 75)],
  ['search the bottom edge before going below', [roof, stop], box(171, 178, 178, 200)],
  ['search below before going down a side', [roof, low, stop], box(171, 201, 178, 218)],
  ['try the right side before the left', [roof, floor], box(218, 110, 303, 168)],
  ['use the left side when the right is blocked', [roof, floor, right], box(15, 110, 100, 168)],
]) {
  test(rule, () => {
    const { x, y } = place(part, size, { ...clear, words })
    assert.ok(x >= area.left && x <= area.right && y >= area.top && y <= area.bottom, `at ${x}, ${y}`)
  })
}

test('the top search moves left in steps of eight', () => {
  const positions = Array.from({ length: 9 }, (_, i) =>
    place(part, size, { ...clear, words: [left, box(260 - i, 0, 400, 300)] }).x)
  assert.equal(new Set(positions).size, 2)
  assert.equal(positions[0] - positions[8], 8)
})

test('one pixel too high or too far left rules out an otherwise free corner', () => {
  const top = place(part, size, { ...clear, bounds: box(86, 88, 314, 300) })
  assert.ok(top.y >= 88, `at ${top.y}`)
  const mirror = place(part, size, { ...clear, bounds: box(87, 87, 300, 200) })
  assert.ok(mirror.x >= 87 && mirror.x <= 218, `at ${mirror.x}`)
})

test('a tag cannot hang below the drawing even when the other three edges have room', () => {
  const { y } = place(part, size, { ...clear, bounds: box(0, 0, 400, 220), words: [roof, low] })
  assert.ok(y >= 110 && y <= 168, `at ${y}`)
})

const mapOf = (page, path) => page.locator(`[data-relay-path="${path}"] .relay-map:visible`)
const button = (page, name) => page.getByRole('button', { name, exact: true })
const tags = (page) => page.locator('.relay-map span.relay-tag', { hasText: /^Changes$/ })

// Read all boxes in one frame, in viewport coordinates. Only a pinned name survives a sequence crop.
function measure(map, ids) {
  const svg = [...map.querySelectorAll('svg[data-layout]')].find((el) => el.getClientRects().length)
  const rect = (el) => el.getBoundingClientRect().toJSON()
  const visible = (el) => {
    const { width, height } = el.getBoundingClientRect()
    return width && height && el.checkVisibility({ visibilityProperty: true, opacityProperty: true })
  }
  const pins = [...map.querySelectorAll('[data-pin]')]
  const parts = ids.map((id) => {
    const name = CSS.escape(id)
    const pin = pins.find((el) => el.dataset.pin === id)
    const outline = pin ?? svg.querySelector(`[data-node="${name}"] .face`)
      ?? svg.querySelector(`[data-group="${name}"] :is(rect,path)`)
    return { id, box: rect(outline) }
  })
  const drawing = rect(svg)
  const marks = [...svg.querySelectorAll('text, [data-terminal]')].filter(visible)
    .map((el) => ({
      name: el.dataset.terminal ?? el.textContent, end: el.hasAttribute('data-terminal'), box: rect(el),
    }))
    .filter(({ box }) => box.bottom > drawing.top && box.top < drawing.bottom)
  for (const pin of pins) {
    const text = document.createRange()
    text.selectNodeContents(pin)
    for (const line of text.getClientRects()) marks.push({ name: pin.dataset.pin, box: line.toJSON() })
  }
  const labels = [...map.querySelectorAll('span.relay-tag')].filter(visible).map(rect)
  return { parts, marks, labels, drawing, pinned: pins.length > 0 }
}

const overlaps = (a, b) => a.left < b.right && a.right > b.left && a.top < b.bottom && a.bottom > b.top
function beside(tag, part) {
  const x = (tag.left + tag.right) / 2
  const y = (tag.top + tag.bottom) / 2
  return (x >= part.left && x <= part.right && tag.bottom >= part.top - 3 && tag.top <= part.bottom + 3) ||
    (y >= part.top && y <= part.bottom && tag.right >= part.left - 3 && tag.left <= part.right + 3)
}

async function tagged(page, path, ...ids) {
  const map = mapOf(page, path)
  const { labels, marks, parts, drawing, pinned } = await map.evaluate(measure, ids)
  assert.equal(labels.length, ids.length, `visible tags in ${path} for ${ids.join(', ')}`)
  assert.equal(await tags(page).filter({ visible: true }).count(), ids.length, 'visible Changes labels')
  assert.equal(await page.locator('[data-relay-away] .relay-tag').count(), 0, 'no tags left in other views')
  assert.ok(marks.some((mark) => !mark.end && mark.name), 'the drawing has words')
  assert.ok(marks.some((mark) => mark.end), 'the drawing has arrowheads')
  for (const { id, box } of parts) {
    assert.equal(labels.filter((tag) => beside(tag, box)).length, 1, `one tag by ${id}`)
  }
  for (const [i, tag] of labels.entries()) {
    assert.deepEqual([tag.width, tag.height], [82, 22])
    assert.ok(tag.left >= drawing.left - 14 && tag.right <= drawing.right + 14, 'within the sides')
    assert.ok((pinned || tag.top >= drawing.top - 14) && tag.bottom <= drawing.bottom, 'within the height')
    for (const mark of marks) assert.ok(!overlaps(tag, mark.box), `tag ${i} covers ${mark.name}`)
    for (const other of labels.slice(i + 1)) assert.ok(!overlaps(tag, other), 'tags overlap')
  }
  return labels
}

for (const [kind, html, id] of drawings) {
  for (const column of [1088, 768, 328]) {
    test(`the ${kind} tag clears names and arrowheads at ${column} px`, async (t) => {
      const page = await open(t, html, { column })
      await follow(page, 'update')
      await tagged(page, 'shop', id)
    })
  }
}

test('only Payments and Card provider carry tags, and a click on a tag opens the part when it can', async (t) => {
  const page = await open(t, await article(short))
  await follow(page, 'provider')
  await button(page, 'Explore Payments').scrollIntoViewIfNeeded()
  const labels = await tagged(page, 'shop', 'payments', 'bank')
  const { parts } = await mapOf(page, 'shop').evaluate(measure, ['payments', 'bank'])
  const [payments, bank] = parts.map(({ box }) => labels.find((tag) => beside(tag, box)))
  const click = (tag) => page.mouse.click((tag.left + tag.right) / 2, (tag.top + tag.bottom) / 2)
  await click(bank)
  await settled(page)
  assert.deepEqual((await reader(page)).views, ['plan', 'shop'])
  await click(payments)
  assert.deepEqual((await reader(page)).views, ['plan', 'shop.payments'])
  assert.equal(await tags(page).count(), 0)
  await button(page, 'Back to Online shop').click()
  await tagged(page, 'shop', 'payments', 'bank')
})

test('a click on the tag of a group opens the group', async (t) => {
  const page = await open(t, await article(
    fence('gantt', '%%@relay 1', '%%@view plan', '%%@changes update shop.office', 'Update :update, 2027-01-04, 5d') +
    fence(...group) + fence('flowchart LR', 'c --> d', '%%@relay 1', '%%@view shop.office')))
  await follow(page, 'update')
  await tagged(page, 'shop', 'office')
  await tags(page).click()
  assert.deepEqual((await reader(page)).views, ['plan', 'shop.office'])
})

test('a change to Retries marks Payments one level up, then Retries again inside', async (t) => {
  const html = await article(short.replace('retries shop.payments', 'retries shop.payments.retries'))
  const page = await open(t, html)
  await follow(page, 'retries')
  await tagged(page, 'shop.payments', 'retries')
  await button(page, 'Back to Online shop').click()
  await tagged(page, 'shop', 'payments')
  await button(page, 'Explore Payments').click()
  await tagged(page, 'shop.payments', 'retries')
})

test('two paths through Payments share one tag outside and have their own inside', async (t) => {
  const paths = 'shop.payments.retries shop.payments.charge shop.orders'
  const page = await open(t, await article(short.replace('shop.payments shop.bank', paths)))
  await follow(page, 'provider')
  await tagged(page, 'shop', 'payments', 'orders')
  await button(page, 'Explore Payments').click()
  await tagged(page, 'shop.payments', 'retries', 'charge')
})

test('following a task that names only the shop removes the old tags for good', async (t) => {
  const page = await open(t, await article(short.replace('retries shop.payments', 'retries shop')))
  await follow(page, 'provider')
  await tagged(page, 'shop', 'payments', 'bank')
  await follow(page, 'retries')
  assert.equal(await tags(page).count(), 0)
  await page.setViewportSize({ width: 360, height: 800 })
  await button(page, 'Explore Payments').click()
  await button(page, 'Back to Online shop').click()
  await settled(page)
  assert.equal(await tags(page).count(), 0)
})

test('a dot and a quote are part of the IDs, even in a drawing narrower than a tag and a half', async (t) => {
  const html = await change('shop."api.v2" shop."a\\"b"',
    'flowchart LR', 'api --> api.v2[API] --> a"b[Bank]', ...shop)
  const page = await open(t, html, { column: 328 })
  await follow(page, 'update')
  const svg = mapOf(page, 'shop').locator('svg[data-layout]:visible')
  assert.ok((await svg.boundingBox()).width < 123)
  await tagged(page, 'shop', 'api.v2', 'a"b')
})

test('a missing part and a part with no size leave only the other named part tagged', async (t) => {
  const html = await article(short.replace('shop.payments shop.bank', 'shop.orders shop.payments shop.bank'))
  const page = await open(t, html)
  const map = mapOf(page, 'shop')
  await map.locator('[data-node=orders]').evaluateAll((nodes) => nodes.forEach((node) => node.remove()))
  await map.locator('[data-node=payments]').evaluateAll((nodes) => {
    for (const node of nodes) node.style.display = 'none'
  })
  await follow(page, 'provider')
  await tagged(page, 'shop', 'bank')
})

test('when two corners are less than a tag apart the second tag finds another place', async (t) => {
  const page = await open(t, await change('shop.a shop.b', ...group), { column: 328 })
  await page.addStyleTag({ content: '[data-relay-path=shop] svg[data-layout] { transform: scaleX(.73) }' })
  await follow(page, 'update')
  const { parts } = await mapOf(page, 'shop').evaluate(measure, ['a', 'b'])
  assert.ok(parts[1].box.right - parts[0].box.right < 82)
  await tagged(page, 'shop', 'a', 'b')
})

test('six neighboring participants keep separate tags as the reader scrolls both ways', async (t) => {
  const paths = 'shop.a shop.b shop.c shop.d shop.e shop.f'
  const page = await open(t, await change(paths, ...messages), { column: 328 })
  const map = mapOf(page, 'shop')
  await map.evaluate((el) => {
    el.style.maxHeight = '180px'
    el.scrollTo(60, 12)
  })
  await follow(page, 'update')
  await tagged(page, 'shop', 'a', 'b', 'c', 'd', 'e', 'f')
  await map.evaluate((el) => el.scrollTo(145, 28))
  await settled(page)
  assert.deepEqual(await map.evaluate((el) => [el.scrollLeft, el.scrollTop]), [145, 28])
  await tagged(page, 'shop', 'a', 'b', 'c', 'd', 'e', 'f')
})

test('the tag follows the pinned participant name when a phone shows a single message', async (t) => {
  const page = await open(t, await change('shop.c', ...messages), { column: 328 })
  await follow(page, 'update')
  await tagged(page, 'shop', 'c')
  await button(page, 'Next step').click()
  await mapOf(page, 'shop').locator('[data-pin=c]').waitFor()
  await tagged(page, 'shop', 'c')
  await button(page, 'Show all 5 messages').click()
  await tagged(page, 'shop', 'c')
})

test('a tag follows the new layout and changes from light to dark paper with the drawing', async (t) => {
  const page = await open(t, await article(short))
  await follow(page, 'retries')
  const [wide] = await tagged(page, 'shop', 'payments')
  const lettering = () => tags(page).evaluate((el) => {
    const { fontSize, fontWeight, color } = getComputedStyle(el)
    return [el.ariaHidden, fontSize, fontWeight, color]
  })
  const paper = () => mapOf(page, 'shop').evaluate((map) =>
    getComputedStyle(map.closest('figure')).backgroundColor)
  const light = await paper()
  assert.deepEqual(await lettering(), ['true', '13px', '650', light])
  await page.setViewportSize({ width: 360, height: 800 })
  await settled(page)
  const [phone] = await tagged(page, 'shop', 'payments')
  assert.notEqual(phone.left, wide.left)
  await page.emulateMedia({ colorScheme: 'dark' })
  const dark = await paper()
  assert.notEqual(dark, light)
  assert.deepEqual(await lettering(), ['true', '13px', '650', dark])
  await tagged(page, 'shop', 'payments')
})

test('a story hides tags outside the phone crop and brings each back with its part', async (t) => {
  const page = await open(t, await article(long), { column: 328, reducedMotion: 'no-preference' })
  await follow(page, 'provider')
  await settled(page)
  const scope = page.locator('[data-relay-path=shop] .relay-scope:visible')
  if (await scope.getAttribute('aria-pressed') === 'false') await scope.click()
  await tagged(page, 'shop', 'payments', 'bank')
  await scope.click()
  const { parts, drawing } = await mapOf(page, 'shop').evaluate(measure, ['payments', 'bank'])
  assert.ok(parts.every(({ box }) => box.width && box.top > drawing.bottom))
  await tagged(page, 'shop')
  await button(page, 'Next step').click()
  await button(page, 'Continue').waitFor()
  await tagged(page, 'shop', 'payments')
  await button(page, 'Next step').click()
  await button(page, 'Continue').waitFor()
  await tagged(page, 'shop', 'payments', 'bank')
})
