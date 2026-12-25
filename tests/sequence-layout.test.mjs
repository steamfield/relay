/** Sequence placement, independent of the Mermaid reader and the SVG it will draw. */
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { chromium } from 'playwright-core'
import { prepare } from '@steamfield/relay'
import { layout } from '@steamfield/relay/layout'
import { value } from './fixtures.mjs'
import { phone, view, wide } from './sequence-fixtures.mjs'

const shop = ['Checkout', 'Payments', 'Card provider']
const five = ['Order service', 'Payment retry', 'Card provider', 'Invoice data', 'Customer care']
const seven = ['Shop', 'Orders', 'Billing', 'Mail', 'Print', 'Audit', 'Bank']
const names = (count) => Array.from({ length: count }, (_, i) => 'Shop ' + i)
const calls = (count) => Array.from({ length: count }, () => [0, 1, 'Pay'])

function conversation(labels, messages = []) {
  const nodes = labels.map((label, i) => ({ ...view.nodes[0], id: 'p' + i, label }))
  const counts = new Map()
  const edges = messages.map(([a, b, label]) => {
    const from = nodes[a].id
    const to = nodes[b].id
    const pair = from + '>' + to
    const n = (counts.get(pair) ?? 0) + 1
    counts.set(pair, n)
    return { ...view.edges[0], id: n === 1 ? pair : pair + '#' + n, from, to, label }
  })
  const items = edges.map(({ id }) => ({ type: 'message', key: id }))
  return { ...view, nodes, edges, sequence: { items } }
}

async function draw(input, width = 1088) {
  const geometry = value(await layout(input, width))
  assert.ok(geometry.sequence, 'Expected lifelines for a sequence')
  return geometry
}

for (const [width, expected] of [[1088, wide], [328, phone]]) {
  test(`the shop keeps its exact names, lifelines and message positions at ${width} px`, async () => {
    assert.deepEqual(await draw(view, width), expected)
  })
}

test('losing the outer margins leaves the 248 px gaps intact', async () => {
  const g = await draw(view, 684)
  assert.equal(g.width, 684)
  assert.deepEqual(g.boxes.map(({ x, w }) => [x, w]), [[14, 160], [262, 160], [510, 160]])
})

test('gaps shrink before the participant boxes do', async () => {
  const g = await draw(view, 620)
  assert.ok(g.width <= 620)
  assert.deepEqual(g.boxes.map((box) => box.w), [160, 160, 160])
  const [a, b, c] = g.boxes
  assert.ok(a.x + a.w < b.x && b.x + b.w < c.x && c.x + c.w <= g.width)
})

test('a long message shares its width across both gaps it crosses and leaves the third alone', async () => {
  const input = conversation(names(4), [[0, 1, 'Pay'], [2, 0, 'W'.repeat(40)], [2, 3, 'Done']])
  const g = await draw(input, 1120)
  const [a, b, c, d] = g.sequence.lines.map((line) => line.x)
  assert.ok(b - a > 248 && c - b > 248)
  assert.ok(c - a >= 573, 'forty wide capitals must fit between the outer lifelines')
  assert.equal(d - c, 248)
  assert.ok(g.width <= 1120)
  const reply = g.routes[1]
  assert.equal(reply.label.lines, undefined)
  assert.ok(Math.abs(reply.label.x - (a + c) / 2) <= 0.5)
  assert.deepEqual(reply.points, [{ x: c, y: 170 }, { x: a, y: 170 }])
})

test('the message number and its two spaces take room in the gap', async () => {
  const input = conversation(shop, [[0, 1, 'W'.repeat(20)]])
  const numbered = structuredClone(input)
  numbered.sequence.items[0].number = '10000'
  const gap = (g) => g.sequence.lines[1].x - g.sequence.lines[0].x
  const plain = gap(await draw(input))
  assert.ok(plain > 248)
  // Five digits alone take at most 46 px at 13 px. The two spaces add another 9.
  assert.ok(gap(await draw(numbered)) - plain >= 49)
})

test('a written break lowers the arrow and following rows by one 16 px line', async () => {
  const input = conversation(shop, [[0, 1, 'Pay for\norder'], [1, 0, 'Paid']])
  const g = await draw(input)
  const [first, second] = g.routes
  assert.deepEqual(first.label, { x: 236, y: 110, lines: ['Pay for', 'order'] })
  assert.deepEqual(first.points, [{ x: 112, y: 136 }, { x: 360, y: 136 }])
  assert.equal(second.points[0].y, 186)
  assert.equal(g.height, 212)
})

test('an 80-character word wraps instead of pushing a wide drawing out of its column', async () => {
  const word = 'W'.repeat(80)
  const g = await draw(conversation(shop, [[0, 1, word], [1, 2, 'Next']]), 720)
  assert.ok(g.width <= 720)
  const [first, next] = g.routes
  const { lines, y } = first.label
  assert.ok(lines?.length > 1)
  assert.equal(lines.join(''), word)
  assert.equal(y, 110)
  assert.equal(first.points[0].y, y + 16 * (lines.length - 1) + 10)
  assert.equal(next.points[0].y, first.points[0].y + 50)
})

test('a phone message may use space beyond the two lifelines it joins', async () => {
  const g = await draw(conversation(shop, [[0, 1, 'W'.repeat(16)]]), 328)
  const [{ label, points }] = g.routes
  assert.equal(label.lines, undefined)
  assert.equal(points[0].y, 106)
  assert.ok(label.x >= 115 && label.x <= 213)
})

test('a name of 80 unbroken characters makes room above the first message', async () => {
  const name = 'W'.repeat(80)
  const g = await draw(conversation([name, 'Shop'], [[0, 1, 'Pay']]))
  const [box] = g.boxes
  assert.ok(box.lines.length > 1)
  assert.equal(box.lines.join(''), name)
  assert.ok(box.h > 48)
  assert.equal(g.sequence.lines[0].top, box.y + box.h)
  assert.ok(g.routes[0].label.y - 12 > box.y + box.h)
})

test('a lone participant can send to itself and return to the same lifeline', async () => {
  const g = await draw(conversation(['Shop'], [[0, 0, 'Check']]))
  assert.equal(g.sequence.lines.length, 1)
  const [{ x, bottom }] = g.sequence.lines
  const [{ points, label }] = g.routes
  assert.deepEqual(points[0], { x, y: 112 })
  assert.deepEqual(points.at(-1), { x, y: 134 })
  assert.equal(Math.max(...points.map((p) => p.x)), x + 30)
  assert.equal(label.y, 127)
  assert.ok(label.x > x + 38)
  assert.equal(bottom, 160)
})

test('a loop between columns fits in the gap and the next message starts below its return', async () => {
  const g = await draw(conversation(shop, [[1, 1, 'Check'], [1, 2, 'Charge']]))
  const [loop, charge] = g.routes
  assert.equal(g.width, 720)
  assert.deepEqual(loop.points[0], { x: 360, y: 112 })
  assert.deepEqual(loop.points.at(-1), { x: 360, y: 134 })
  assert.equal(Math.max(...loop.points.map((p) => p.x)), 390)
  assert.deepEqual(charge.points, [{ x: 360, y: 184 }, { x: 608, y: 184 }])
})

test('the last column grows the drawing to include the loop and all its text', async () => {
  const g = await draw(conversation(shop, [[2, 2, 'W'.repeat(8)]]))
  const x = g.sequence.lines[2].x
  const [{ label, points }] = g.routes
  assert.equal(points[0].x, x)
  assert.equal(points.at(-1).x, x)
  assert.equal(Math.max(...points.map((p) => p.x)), x + 30)
  // Eight wide capitals occupy about 115 px. The label starts 8 px beyond the turn.
  assert.ok(Math.abs(label.x - (x + 38 + 58)) <= 1)
  assert.ok(g.width > 720 && label.x + 57 <= g.width)
})

test('declared participants keep their lifelines without any messages', async () => {
  const g = await draw(conversation(shop))
  assert.deepEqual(g.routes, [])
  assert.deepEqual(g.sequence.lines.map(({ part, top, bottom }) => [part, top, bottom]), [
    ['p0', 62, 96], ['p1', 62, 96], ['p2', 62, 96],
  ])
})

// Eight rows reach 496 px. Nine extra lines reach exactly 640.
for (const [last, bottom, repeat] of [['A', 640, undefined], ['A\nB', 656, 656]]) {
  const where = repeat ? 'again below the lifelines' : 'only at the top'
  test(`at ${bottom} px the names appear ${where}`, async () => {
    const messages = calls(8)
    for (const i of [0, 1, 2]) messages[i][2] = 'A\nB\nC\nD'
    messages[7][2] = last
    const g = await draw(conversation(shop, messages))
    assert.equal(g.sequence.repeat, repeat)
    assert.equal(g.boxes.length, 3)
    assert.deepEqual(g.sequence.lines.map((line) => line.bottom), [bottom, bottom, bottom])
    if (repeat) assert.ok(g.height >= 704)
    else assert.equal(g.height, 640)
  })
}

test('four phone names alternate rows and leave room above a long name for its icon', async () => {
  const input = conversation(['Shop', 'Dispatchers', 'Stock', 'Courier'], [[0, 3, 'Deliver']])
  input.nodes[1].kind = 'worker'
  const g = await draw(input, 328)
  assert.equal(g.sequence.names, 'staggered')
  assert.deepEqual(g.boxes.map(({ y, w }) => [y, w]), [[2, 112], [60, 112], [2, 112], [60, 112]])
  assert.deepEqual(g.boxes[1].lines, ['Dispatchers'])
  assert.ok(g.boxes[1].titleY >= 36)
})

test('preparing five long names keeps the 328 px drawing with two rows and no scrolling', async () => {
  const input = conversation(five, [[0, 4, 'Send receipt']])
  const { layouts } = value(await prepare(input))
  const { compact } = layouts
  assert.equal(compact.width, 328)
  assert.equal(compact.sequence.names, 'staggered')
  assert.deepEqual(compact.boxes.map((box) => box.y), [2, 60, 2, 60, 2])
  assert.ok(compact.boxes.every((box) => box.w <= 112 && box.x >= 0 && box.x + box.w <= 328))
  assert.deepEqual(compact, await draw(input, 328))
})

test('seven phone names scroll at full size with distant messages anchored at the left end', async () => {
  const g = await draw(conversation(seven, [[1, 6, 'WW'], [6, 1, 'WW']]), 328)
  assert.equal(g.sequence.names, 'scroll')
  assert.deepEqual(g.sequence.lines.map((line) => line.x), [52, 156, 260, 364, 468, 572, 676])
  assert.ok(g.width >= 728)
  assert.deepEqual(g.boxes.map((box) => box.w), [88, 88, 88, 88, 88, 88, 88])
  for (const { label } of g.routes) {
    // Left end + 10, then half of two wide capitals to the middle of the text.
    assert.ok(Math.abs(label.x - 181) <= 1)
  }
  assert.ok(g.routes[1].label.y - 12 > g.routes[0].points[0].y + 18)
})

for (const width of [328, 480]) {
  test(`all twelve participants keep distinct columns beyond a ${width} px viewport`, async () => {
    const g = await draw(conversation(names(12), [[11, 0, 'Ready']]), width)
    assert.ok(g.width > width)
    assert.equal(g.boxes.length, 12)
    const xs = g.sequence.lines.map((line) => line.x)
    assert.equal(xs.length, 12)
    assert.ok(xs.every((x, i) => x > (xs[i - 1] ?? 0) && x < g.width))
    assert.deepEqual(g.routes[0].points.map((p) => p.x), [xs[11], xs[0]])
  })
}

test('phone names and messages fit at 13 px without overlapping or losing text', async (t) => {
  const browser = await chromium.launch()
  t.after(() => browser.close())
  const page = await browser.newPage()
  for (const labels of [shop, five, seven, ['W'.repeat(80), 'Bank']]) {
    const input = conversation(labels, [[0, 1, 'Pay'], [1, 0, 'W'.repeat(80)]])
    const g = await draw(input, 328)
    const texts = g.boxes.flatMap((box) => box.lines)
    const messages = g.routes.map((r, i) => r.label.lines ?? [input.edges[i].label])
    const widths = await page.evaluate((texts) => {
      const pen = document.createElement('canvas').getContext('2d')
      pen.font = '600 13px system-ui, sans-serif'
      pen.fontKerning = 'none'
      return Object.fromEntries(texts.map((s) => [s, pen.measureText(s).width]))
    }, [...texts, ...messages.flat()])
    const occupied = []
    function reserve(text, x, y) {
      const right = x + widths[text]
      assert.ok(x >= 0 && right <= g.width && y >= 12 && y + 3 <= g.height, text)
      for (const other of occupied) {
        assert.ok(
          Math.abs(y - other.y) >= 16 || right <= other.x || x >= other.right,
          `${text} overlaps ${other.text}`,
        )
      }
      occupied.push({ text, x, right, y })
    }
    assert.equal(g.boxes.length, labels.length)
    for (const [i, box] of g.boxes.entries()) {
      assert.equal(box.lines.join('').replaceAll(' ', ''), labels[i].replaceAll(' ', ''))
      for (const [j, text] of box.lines.entries()) {
        const baseline = box.titleY + j * 16
        assert.ok(baseline >= 12 && baseline + 3 <= box.h && 9 + widths[text] <= box.w, text)
        reserve(text, box.x + 9, box.y + baseline)
      }
    }
    assert.equal(messages.length, 2)
    for (const [i, lines] of messages.entries()) {
      const { label, points } = g.routes[i]
      assert.equal(lines.join(''), input.edges[i].label)
      assert.equal(label.y + 16 * (lines.length - 1), points[0].y - 10)
      for (const [j, text] of lines.entries()) reserve(text, label.x - widths[text] / 2, label.y + j * 16)
    }
  }
})

test('sixty messages keep whole pixel positions and identical bytes on a second run', async () => {
  const input = conversation(shop, calls(60))
  const g = await draw(input)
  assert.equal(g.routes.length, 60)
  assert.equal(g.routes.at(-1).points[0].y, 3070)
  for (const route of g.routes) {
    for (const { x, y } of [...route.points, route.label]) {
      assert.ok(Number.isInteger(x) && Number.isInteger(y))
    }
  }
  assert.equal(JSON.stringify(await draw(structuredClone(input))), JSON.stringify(g))
})

const missing = structuredClone(view)
delete missing.sequence
for (const [problem, input] of [
  ['a missing sequence', missing],
  ['13 participants', conversation(names(13))],
  ['61 messages', conversation(shop, calls(61))],
  ['301 characters in a message', conversation(shop, [[0, 1, 'W'.repeat(301)]])],
]) {
  test(`layout refuses ${problem} with a diagnostic`, async () => {
    const result = await layout(input, 1088)
    assert.equal(result.ok, false)
    assert.deepEqual(result.diagnostics.map((d) => d.code), ['E_LAYOUT'])
    const [error] = result.diagnostics
    assert.ok(error.message && error.repair)
    assert.equal(error.cause, undefined)
  })
}
