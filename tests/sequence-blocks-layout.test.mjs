/** Where the blocks, notes, grounds, bars and boxes of a sequence go, and parts that start or end partway. */
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { layout } from '@steamfield/relay/layout'
import { value } from './fixtures.mjs'
import { phone, view, wide } from './sequence-blocks-fixtures.mjs'

const say = (from, to, label = 'Pay') => ({ type: 'message', from, to, label })
const note = (side, parts, text) => ({ type: 'note', side, parts, text })
const busy = (part, on = true) => ({ type: 'busy', part, on })
const create = (part) => ({ type: 'create', part })
const end = (part) => ({ type: 'end', part })
const ground = (...items) => ({ type: 'ground', items })
/** Each branch is its text, then its items. */
const block = (kind, ...branches) => ({
  type: 'block', kind, branches: branches.map(([text, ...items]) => ({ text, items })),
})
const deep = (levels, ...items) =>
  levels ? [block('opt', ['Level', ...deep(levels - 1, ...items)])] : items

const shop = ['a', 'b', 'c']
const names = (count) => Array.from({ length: count }, (_, i) => 'p' + i)

/** A view with messages `m1`, `m2` and so on, and everything else keyed in the order it opens. */
function scene(ids, items, boxes = []) {
  const edges = []
  let opened = 0
  function keyed({ from, to, label, ...item }) {
    if (item.type === 'message') {
      const id = 'm' + (edges.length + 1)
      edges.push({ ...view.edges[0], id, from, to, label })
      return { type: 'message', key: id }
    }
    const made = { ...item, key: 'item-' + ++opened }
    if (item.items) made.items = item.items.map(keyed)
    if (item.branches)
      made.branches = item.branches.map((branch) => {
        const key = 'item-' + ++opened
        return { ...branch, key, items: branch.items.map(keyed) }
      })
    return made
  }
  const groups = boxes.map(([label, ...nodes], i) => ({ id: 'box-' + (i + 1), label, nodes, inside: null }))
  const groupOf = (id) => groups.find(({ nodes }) => nodes.includes(id))?.id ?? null
  const nodes = ids.map((id) => {
    return { ...view.nodes[0], id, label: id.toUpperCase(), group: groupOf(id) }
  })
  return { ...view, nodes, groups, sequence: { items: items.map(keyed) }, edges }
}

const draw = async (input, width = 1088) => value(await layout(input, width))
const ys = (g) => g.routes.map((route) => route.points[0].y)
const xs = (g) => g.routes.map((route) => route.points.map((point) => point.x))
const byId = (areas, id) => areas.find((area) => area.id === id)
const area = ({ x, y, w, h }) => [x, y, w, h]
const across = (a, b) => a.x < b.x + b.w && b.x < a.x + a.w
const overlap = (a, b) => across(a, b) && a.y < b.y + b.h && b.y < a.y + a.h

/** Checks what holds whatever the text: rows follow each other, and all is inside what it belongs to. */
function assertSound(input, g) {
  const { frames, grounds, notes, bars, lines } = g.sequence
  const made = JSON.stringify(input.sequence.items)
  const createdItem = (part) => `"type":"create","part":"${part}"`
  for (const rect of [...g.boxes, ...g.groups, ...frames, ...grounds, ...notes, ...bars]) {
    assert.ok(area(rect).every(Number.isInteger), rect.id + ' is off the pixel grid')
    assert.ok(rect.x >= 0 && rect.y >= 0 && rect.w > 0 && rect.h > 0, rect.id)
    assert.ok(rect.x + rect.w <= g.width && rect.y + rect.h <= g.height, rect.id + ' leaves the drawing')
  }
  for (const { part, top, bottom } of lines) {
    const box = byId(g.boxes, part)
    // A phone hangs a created part 9 px under its message, where its line starts.
    const hangs = g.sequence.names && made.includes(createdItem(part))
    assert.equal(top, hangs ? box.y - 9 : box.y + box.h, part)
    assert.ok(top <= bottom && bottom <= g.height, part)
  }
  const found = { block: 0, ground: 0, note: 0 }
  const created = new Set()

  function rowOf({ key }) {
    const { points, label } = g.routes.find((route) => route.key === key)
    const far = g.sequence.far?.find((words) => words.key === key)
    const left = Math.min(...points.map((p) => p.x), label.x)
    const right = Math.max(...points.map((p) => p.x), label.x)
    const top = Math.min(points[0].y, label.y - 12)
    const bottom = Math.max(points.at(-1).y, far ? far.y + 16 * (far.lines.length - 1) : 0)
    return { x: left, y: top, w: right - left, h: bottom - top }
  }

  /** @returns The lowest edge of the items, which start below `from`. */
  function walk(items, from, holder) {
    let below = from
    let part
    function put(rect, what) {
      assert.ok(rect.y >= below, `${what} starts at ${rect.y}, above ${below}`)
      below = rect.y + rect.h
      if (!holder) return
      const inside = rect.x >= holder.x && rect.x + rect.w <= holder.x + holder.w
      assert.ok(inside, what + ' is wider than its frame')
      assert.ok(below <= holder.y + holder.h, what + ' runs below its frame')
    }
    for (const item of items) {
      if (item.type === 'create') {
        created.add(item.part)
        part = byId(g.boxes, item.part)
      } else if (item.type === 'message') {
        const row = rowOf(item)
        const bottom = Math.max(row.y + row.h, part ? part.y + part.h : 0)
        const y = Math.min(row.y, part?.y ?? Infinity)
        put({ ...row, y, h: bottom - y }, item.key)
        part = undefined
      } else if (item.type === 'note') {
        found.note++
        put(byId(notes, item.key), item.key)
      } else if (item.type === 'ground') {
        found.ground++
        const rect = byId(grounds, item.key)
        put(rect, item.key)
        walk(item.items, rect.y, rect)
      } else if (item.type === 'block') {
        const drawn = item.branches.map((branch) => byId(frames, branch.key))
        assert.equal(new Set(drawn.map(({ x, w }) => x + ' ' + w)).size, 1, 'branches differ in width')
        for (const [i, frame] of drawn.entries()) {
          found.block++
          put(frame, frame.id)
          const heading = frame.heading.y + 16 * (frame.heading.lines.length - 1)
          assert.ok(heading < frame.y + frame.h, 'a label runs below its frame')
          walk(item.branches[i].items, heading, frame)
        }
      }
    }
  }
  const first = g.boxes.filter((box) => !made.includes(createdItem(box.id)))
  walk(input.sequence.items, Math.max(0, ...[...first, ...g.groups].map((box) => box.y + box.h)))
  assert.deepEqual([frames.length, grounds.length, notes.length], [found.block, found.ground, found.note])
}

async function drawSound(input, width) {
  const g = await draw(input, width)
  assertSound(input, g)
  return g
}

for (const [width, expected] of [[1088, wide], [328, phone]])
  test(`the bank’s two answers get a frame each at ${width} px`, async () => {
    assert.deepEqual(await draw(view, width), expected)
  })

for (const [width, outer, inner, line, height] of [
  [1088, [274, 92, 420, 168], [286, 142, 396, 92], 214, 292],
  [328, [1, 82, 320, 164], [7, 132, 308, 88], 200, 278],
])
  test(`a block in a block is inset on both sides at ${width} px`, async () => {
    const g = await drawSound(scene(shop, deep(2, say('b', 'c'))), width)
    const frames = ['item-2', 'item-4'].map((id) => byId(g.sequence.frames, id))
    assert.deepEqual(frames.map(area), [outer, inner])
    assert.deepEqual(frames.map((frame) => frame.level), [0, 1])
    assert.deepEqual([ys(g), g.height], [[line], height])
  })

for (const [width, inset] of [[1088, 12], [328, 6]])
  test(`blocks four deep stay in a ${width} px column and in each other`, async () => {
    const g = await drawSound(scene(shop, deep(4, say('a', 'c'))), width)
    assert.ok(g.width <= width)
    const frames = g.sequence.frames.toSorted((a, b) => a.level - b.level)
    assert.deepEqual(frames.map((frame) => frame.level), [0, 1, 2, 3])
    for (const [i, frame] of frames.slice(1).entries()) {
      const around = frames[i]
      assert.ok(frame.x - around.x >= inset && around.x + around.w - frame.x - frame.w >= inset)
    }
  })

test('a long message four blocks deep on a phone keeps its text inside the innermost frame', async () => {
  const g = await drawSound(scene(shop, deep(4, say('a', 'c', 'W'.repeat(80)))), 328)
  const { x, w } = g.sequence.frames.find((frame) => frame.level === 3)
  const { label } = g.routes[0]
  assert.equal(label.lines.join(''), 'W'.repeat(80))
  // A capital W is at least 12 px wide in every system font Relay measures for.
  const half = 6 * Math.max(...label.lines.map((line) => line.length))
  assert.ok(label.x - half >= x && label.x + half <= x + w)
})

test('branches between different participants share the width of the whole block', async () => {
  const g = await drawSound(scene(shop, [block('alt', ['Paid', say('a', 'b')], ['Declined', say('b', 'c')])]))
  assert.deepEqual(g.sequence.frames.map(area), [[38, 92, 644, 92], [38, 204, 644, 92]])
})

test('an empty first branch has a frame as wide as the conversation in the other', async () => {
  const g = await drawSound(scene(shop, [block('alt', ['Skipped'], ['Paid', say('a', 'b')])]))
  assert.deepEqual(g.sequence.frames.map(area), [[38, 92, 396, 48], [38, 160, 396, 92]])
  assert.deepEqual(g.sequence.frames[0].heading, { x: 52, y: 113, lines: ['Skipped'] })
  assert.deepEqual([ys(g), g.height], [[232], 284])
})

for (const [what, item] of [
  ['an empty break', block('break', [''])],
  ['a block with only a note', block('opt', ['Remember', note('over', ['b'], 'Keep a copy')])],
  ['a block around an empty block', block('loop', ['', block('opt', [''])])],
  ['a wide note in a narrow block',
    block('opt', ['', say('a', 'b'), note('right', ['b'], 'Keep a copy '.repeat(8).trim())])],
  ['a ground in a block', block('opt', ['', ground(say('b', 'c'))])],
  ['an empty ground', ground()],
])
  for (const width of [1088, 328])
    test(`${what} is placed at ${width} px, with the next message below it`, async () => {
      await drawSound(scene(shop, [item, say('a', 'b')]), width)
    })

test('text beside a loop is inside the frame around it', async () => {
  const g = await drawSound(scene(shop, [block('opt', ['', say('b', 'b', 'W'.repeat(12))])]))
  const [frame] = g.sequence.frames
  const { label } = g.routes[0]
  const longest = Math.max(...(label.lines ?? ['W'.repeat(12)]).map((line) => line.length))
  assert.ok(label.x + 6 * longest <= frame.x + frame.w)
})

test('a long label wraps in its frame, after the words Relay puts before it', async () => {
  const text = Array(40).fill('W').join(' ')
  const g = await drawSound(scene(shop, [block('par', [text, say('a', 'b')], ['Print', say('a', 'c')])]), 328)
  const [{ x, w, heading }, print] = g.sequence.frames
  assert.equal(heading.lines.join(' '), text)
  assert.ok(heading.lines.length > 1)
  // "Together, 1 of 2" takes room from the first line only.
  assert.ok(heading.lines[0].length < heading.lines[1].length)
  for (const line of heading.lines) assert.ok(heading.x + 7 * line.length <= x + w)
  assert.ok(g.routes[0].label.y - 12 > heading.y + 16 * (heading.lines.length - 1))
  assert.deepEqual(print.heading.lines, ['Print'])
})

for (const [width, line, next] of [[1088, 120, 210], [328, 106, 192]])
  test(`a note sits 14 px under a message, over the line it names, at ${width} px`, async () => {
    const items = [say('a', 'b'), note('over', ['b'], 'Keep it'), say('b', 'c')]
    const g = await drawSound(scene(shop, items), width)
    const [{ x, y, w, h, lines }] = g.sequence.notes
    assert.deepEqual([y, h, lines], [line + 14, 34, ['Keep it']])
    assert.ok(Math.abs(x + w / 2 - g.sequence.lines[1].x) <= 1)
    assert.deepEqual(ys(g), [line, next])
  })

test('each line of a note adds 18 px to it and to the row after it', async () => {
  const items = [say('a', 'b'), note('over', ['b'], 'One\nTwo\nThree'), say('b', 'c')]
  const g = await drawSound(scene(shop, items))
  assert.deepEqual(g.sequence.notes[0].lines, ['One', 'Two', 'Three'])
  assert.equal(g.sequence.notes[0].h, 70)
  assert.deepEqual(ys(g), [120, 246])
})

test('a note over two participants is centered between their lines', async () => {
  const g = await drawSound(scene(shop, [note('over', ['a', 'b'], 'Prices are checked again here')]))
  const [{ x, w }] = g.sequence.notes
  assert.ok(Math.abs(x + w / 2 - 236) <= 1)
})

for (const [side, part, i] of [['left', 'a', 0], ['right', 'c', 2]])
  test(`a note ${side} of the outermost participant widens the drawing`, async () => {
    const g = await drawSound(scene(shop, [note(side, [part], 'Keep a copy of the receipt')]))
    const [{ x, w }] = g.sequence.notes
    const line = g.sequence.lines[i].x
    assert.ok(side === 'left' ? x + w <= line : x >= line)
    assert.ok(g.width > 720 && g.width <= 1088)
  })

for (const width of [1088, 328])
  for (const side of ['left', 'right', 'over'])
    test(`a note of 200 characters wraps in a ${width} px column when it is ${side}`, async () => {
      const text = Array(40).fill('word').join(' ') + 's'
      const items = [note(side, [side === 'left' ? 'a' : 'c'], text), say('a', 'b')]
      const g = await drawSound(scene(shop, items), width)
      const [{ h, lines }] = g.sequence.notes
      assert.ok(g.width <= width)
      assert.ok(lines.length > 1)
      assert.equal(lines.join(' '), text)
      assert.equal(h, 16 + 18 * lines.length)
    })

test('messages meet the sides of a bar while it is open, and the line after it closes', async () => {
  const items = [say('a', 'b'), busy('b'), say('b', 'c'), say('c', 'b'), busy('b', false), say('b', 'a')]
  const g = await drawSound(scene(shop, items))
  assert.deepEqual(g.sequence.bars, [{ id: 'item-1', x: 356, y: 120, w: 8, h: 108 }])
  assert.deepEqual(xs(g), [[112, 356], [364, 608], [608, 364], [360, 112]])
  assert.deepEqual(g.routes.map((route) => route.distances), [[0, 244], [0, 244], [0, 244], [0, 248]])
})

test('a bar in a bar moves 4 px to the right and closes first', async () => {
  const items = [
    say('a', 'b'), busy('b'), say('c', 'b'), busy('b'), say('c', 'b'), busy('b', false),
    say('b', 'a'), busy('b', false),
  ]
  const g = await drawSound(scene(shop, items))
  const [outer, inner] = ['item-1', 'item-2'].map((id) => byId(g.sequence.bars, id))
  assert.deepEqual([outer.x, inner.x, outer.w, inner.w], [356, 360, 8, 8])
  assert.ok(outer.y < inner.y && inner.y + inner.h < outer.y + outer.h)
  assert.equal(xs(g)[2][1], 368)
})

test('a bar nobody closes covers the last message and ends with its line', async () => {
  const g = await drawSound(scene(shop, [say('a', 'b'), busy('b'), say('b', 'c'), say('c', 'b')]))
  const [bar] = g.sequence.bars
  assert.equal(bar.y, 120)
  assert.ok(bar.y + bar.h >= ys(g)[2] && bar.y + bar.h <= g.sequence.lines[1].bottom)
})

const printer = [say('a', 'b'), create('c'), say('b', 'c', 'Start'), say('c', 'b', 'Ready')]
test('a created part sits at the end of its message and its line starts below it', async () => {
  const g = await drawSound(scene(shop, printer))
  assert.deepEqual(g.boxes.map(area), [[32, 14, 160, 48], [280, 14, 160, 48], [528, 146, 160, 48]])
  assert.deepEqual(g.sequence.lines.map((line) => line.top), [62, 62, 194])
  assert.deepEqual(xs(g), [[112, 360], [360, 528], [608, 360]])
  assert.deepEqual(ys(g), [120, 170, 238])
  assert.equal(g.routes[1].label.x, 444)
})

test('on a phone a created part hangs below the text of its message', async () => {
  const items = printer.with(2, say('b', 'c', 'W'.repeat(14)))
  const g = await drawSound(scene(shop, items), 328)
  const { points } = g.routes[1]
  const { part, x, top } = g.sequence.lines[2]
  assert.deepEqual([part, points[1]], ['c', { x, y: top }])
  assert.equal(g.boxes[2].y, top + 9)
})

for (const width of [1088, 328]) {
  test(`a part created on the last row is whole and has a line at ${width} px`, async () => {
    const g = await drawSound(scene(shop, printer.slice(0, 3)), width)
    const { top, bottom } = g.sequence.lines[2]
    assert.ok(bottom > top)
  })

  test(`a part created in a block is inside its frame at ${width} px`, async () => {
    const items = [block('opt', ['A copy', create('b'), say('a', 'b'), say('b', 'c')]), say('c', 'a')]
    const g = await drawSound(scene(shop, items), width)
    const [frame] = g.sequence.frames
    const box = g.boxes[1]
    assert.ok(box.x >= frame.x && box.x + box.w <= frame.x + frame.w)
    assert.ok(box.y >= frame.y && box.y + box.h <= frame.y + frame.h)
  })

  test(`the row of a created part is as high as a long name makes it at ${width} px`, async () => {
    const input = scene(shop, printer)
    input.nodes[2].label = 'W'.repeat(80)
    const g = await drawSound(input, width)
    assert.ok(g.boxes[2].h > 48)
  })
}

test('names repeated under a tall drawing have room when the first of them was created', async () => {
  const calls = Array.from({ length: 12 }, () => say('b', 'c'))
  const g = await drawSound(scene(shop, [create('a'), say('b', 'a'), ...calls]))
  assert.ok(g.sequence.repeat > ys(g).at(-1))
  assert.ok(g.height >= g.sequence.repeat + 48)
})

test('the line of an ended participant stops at its last message', async () => {
  const input = scene(shop, [say('a', 'c'), end('c'), say('c', 'a'), say('a', 'b'), say('b', 'a')])
  input.nodes[2].label = 'Card provider'
  const g = await drawSound(input)
  const [a, b, c] = g.sequence.lines
  assert.deepEqual([c.bottom, c.ended], [170, { x: 622, y: 174, lines: ['Card provider ends'] }])
  assert.deepEqual([a.bottom, a.ended, b.bottom, b.ended], [g.height, undefined, g.height, undefined])
  // "Card provider ends" is at least 100 px wide.
  assert.ok(c.ended.x + 100 <= g.width)
})

test('on a phone the words beside a cross stay in the drawing and clear of the line', async () => {
  const input = scene(shop, [say('a', 'c'), end('c'), say('c', 'a'), say('a', 'b')])
  input.nodes[2].label = 'Card provider'
  const g = await drawSound(input, 328)
  const { x, bottom, ended } = g.sequence.lines[2]
  assert.equal(ended.lines.join(' '), 'Card provider ends')
  // The last message runs to the left, so words on that side go under its line.
  assert.ok(ended.y - 12 >= (ended.x < x ? bottom : bottom - 8) && ended.x >= 8)
  // No system font Relay measures for has an average letter under 5 px here.
  const right = ended.x + 5 * Math.max(...ended.lines.map((line) => line.length))
  assert.ok(ended.x >= x + 14 ? right <= 328 : right <= x)
  assert.ok(ended.y + 16 * (ended.lines.length - 1) < g.routes[2].label.y - 12)
})

for (const [what, label] of [['a named box', 'Our systems'], ['a box without a name', '']])
  test(`${what} frames the names of its participants and nothing below them`, async () => {
    const g = await drawSound(scene(shop, [say('a', 'b')], [[label, 'b', 'c']]))
    const [box] = g.groups
    assert.deepEqual([box.id, ...area(box)], ['box-1', 272, 12, 430, 92])
    assert.equal(box.headingWidth > 0, !!label)
    assert.ok(box.headingX >= box.x && box.headingX + box.headingWidth <= box.x + box.w)
    assert.deepEqual(g.boxes.map((name) => name.y), [40, 40, 40])
    assert.deepEqual(ys(g), [166])
  })

test('a box can hold one participant beside a second box with the same name', async () => {
  const g = await drawSound(scene(shop, [say('a', 'b')], [['Ours', 'a'], ['Ours', 'b']]))
  assert.deepEqual(g.groups.map(area), [[24, 12, 182, 92], [272, 12, 182, 92]])
})

for (const members of [['a', 'b'], ['b'], ['b', 'c']])
  test(`a box around ${members.join(' and ')} fits a phone without touching the other names`, async () => {
    const g = await drawSound(scene(shop, [say('a', 'b')], [['Ours', ...members]]), 328)
    const [box] = g.groups
    assert.equal(g.width, 328)
    for (const name of g.boxes) {
      if (!members.includes(name.id)) assert.ok(!overlap(box, name), name.id)
      else assert.ok(name.x >= box.x && name.x + name.w <= box.x + box.w && name.y > box.y, name.id)
    }
  })

test('a box takes no room from staggered names, because the legend lists its members', async () => {
  const items = [say('p0', 'p1')]
  const g = await draw(scene(names(4), items, [['Ours', 'p1', 'p2']]), 328)
  const plain = await draw(scene(names(4), items), 328)
  assert.deepEqual(g.groups.map((box) => box.id), ['box-1'])
  assert.deepEqual([g.boxes, g.routes, g.height], [plain.boxes, plain.routes, plain.height])
})

for (const [width, rect, lines] of [
  [1088, [14, 132, 692, 66], [120, 184, 248]],
  [328, [1, 118, 320, 62], [106, 166, 226]],
])
  test(`a ground lies under its own messages only at ${width} px`, async () => {
    const g = await drawSound(scene(shop, [say('a', 'b'), ground(say('b', 'c')), say('c', 'a')]), width)
    assert.deepEqual(g.sequence.grounds.map(area), [rect])
    assert.deepEqual(ys(g), lines)
  })

test('a ground in a ground leaves the outer one showing above and below', async () => {
  const g = await drawSound(scene(shop, [ground(ground(say('a', 'b')))]))
  const [outer, inner] = ['item-1', 'item-2'].map((id) => byId(g.sequence.grounds, id))
  assert.ok(outer.y < inner.y && inner.y + inner.h < outer.y + outer.h)
})

/** research-archive:mocks/032/tools/long.mjs: every block, a bar, notes, a ground, and a printer that comes and goes. */
const order = scene(['customer', 'shop', 'orders', 'queue', 'worker', 'bank'], [
  note('over', ['customer', 'shop'], 'Prices are checked again here'),
  say('customer', 'shop', 'Check out'), busy('shop'),
  say('shop', 'shop', 'Total the basket'),
  block('break', ['the basket is empty', say('shop', 'customer', 'Nothing to pay for')]),
  block('critical',
    ['saving', say('shop', 'orders', 'Save order'), say('orders', 'shop', 'Order 1042')],
    ['Orders is down', say('shop', 'customer', 'Try again later')]),
  block('loop', ['until approved, up to 3 times',
    say('shop', 'bank', 'Charge $42'),
    block('alt',
      ['approved', say('bank', 'shop', 'Approved')],
      ['declined', say('bank', 'shop', 'Declined')])]),
  busy('shop', false),
  block('opt', ['a gift card was used', say('shop', 'orders', 'Use gift card')]),
  block('par',
    ['tell the customer', say('shop', 'customer', 'Paid')],
    ['print the receipt', say('shop', 'queue', 'Receipt')]),
  ground(
    create('worker'), say('queue', 'worker', 'Start'),
    end('worker'), say('worker', 'customer', 'Text a copy')),
])
for (const width of [1088, 720, 328])
  test(`an order with every kind of block keeps its rows apart at ${width} px`, async () => {
    const g = await drawSound(order, width)
    assert.deepEqual([g.routes.length, g.sequence.frames.length], [14, 9])
  })

test('the largest sequence is placed at both widths within a second, the same way each time', async () => {
  const ids = names(12)
  const calls = (b) => Array.from({ length: 15 }, (_, i) => say(ids[i % 12], ids[(i * 5 + b) % 12]))
  const branches = [0, 1, 2, 3].map((b) => ['Choice ' + b, ...deep(3, ...calls(b))])
  const input = scene(ids, [block('alt', ...branches)])
  const times = []
  const drawn = []
  for (let i = 0; i < 3; i++) {
    const start = process.cpuUsage()
    drawn.push([await draw(input, 1088), await draw(input, 328)])
    const { user, system } = process.cpuUsage(start)
    times.push((user + system) / 1000)
  }
  for (const g of drawn[0]) assertSound(input, g)
  assert.deepEqual(drawn[1], drawn[0])
  // The budget is 100 ms. Eight times that only fails when the work itself has grown.
  assert.ok(Math.min(...times) < 800, times.join(', ') + ' ms')
})
