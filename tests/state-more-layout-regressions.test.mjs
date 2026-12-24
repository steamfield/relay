/** What drawing regions and notes brought to light, beyond the cases in state-more-layout.test.mjs. */
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { compile } from '@steamfield/relay'
import { layout } from '@steamfield/relay/layout'
import { parse } from '@steamfield/relay/source'
import { value } from './fixtures.mjs'
import { clear } from './geometry.mjs'
import { view as order } from './state-regions-fixtures.mjs'

const state = (id, extra) => ({ ...order.nodes[0], id, label: id, ...extra })
const mark = (id, kind) => state(id, { mark: kind, shape: kind === 'choice' ? 'diamond' : 'circle' })
const note = (attached, number = 1, text = 'Keep the receipt') =>
  state('note ' + number, { label: text, shape: 'note', attached })
const link = (from, to, label = '') => ({ ...order.edges[0], id: from + '>' + to, from, to, label })
const group = (id, nodes, extra) => ({ id, label: id, nodes, inside: null, ...extra })
const machine = (parts, edges = [], groups = [], direction = 'LR') => ({
  ...order, direction, edges, groups,
  nodes: parts.map((part) => ({ ...part, group: groups.find(({ nodes }) => nodes.includes(part.id))?.id ?? null })),
})
const regions = (...members) => members.map((nodes, i) =>
  group('region ' + (i + 1), nodes, { parent: 'Active', region: { index: i + 1, count: members.length } }))
const box = (g, id) => g.boxes.find((b) => b.id === id)
const route = (g, key) => g.routes.find((r) => r.key === key).points
const right = (b) => b.x + b.w
const bottom = (b) => b.y + b.h

async function draw(view, width) {
  const g = value(await layout(view, width))
  clear(view, g)
  // When nothing else works, a wide page gets the phone's column, which would hide a mistake.
  assert.equal(g.solves > 0, width === 1088, 'drawn like the other width')
  return g
}

const twelveSteps = { type: 'sequence', count: 12 }

for (const width of [1088, 328]) {
  test('a state that opens a sequence has a line for it under its name at ' + width, async () => {
    const plain = await draw(machine([state('Pay')]), width)
    const opening = await draw(machine([state('Pay', { inside: twelveSteps })]), width)
    assert.equal(box(plain, 'Pay').h, 52)
    assert.equal(box(opening, 'Pay').h, 80)
    assert.equal(box(opening, 'Pay').titleY, 31)
    // "12 messages" is 97 px wide, and it needs 56 more for what is at both of its sides.
    assert.ok(box(opening, 'Pay').w >= 153, 'only ' + box(opening, 'Pay').w + ' px wide')
  })

  test('a composite state that opens a sequence has room for it in its heading at ' + width, async () => {
    const view = (inside) => machine([state('Pay')], [], [group('Active', ['Pay'], { inside })])
    const [plain, opening] = [await draw(view(null), width), await draw(view(twelveSteps), width)]
    const more = opening.groups[0].headingWidth - plain.groups[0].headingWidth
    assert.ok(more >= 70, 'the heading is only ' + more + ' px wider')
  })

  test('the color behind a state stays on the paper at ' + width, async () => {
    const view = machine([state('Pay'), state('Pack')], [link('Pay', 'Pack')])
    const g = await draw(view, width)
    // It is printed 6 px past the right and the bottom of a state.
    for (const b of g.boxes) assert.ok(right(b) + 6 <= g.width && bottom(b) + 6 <= g.height, b.id)
  })
}

test('a composite state has room for the same heading inside another one and by itself', async () => {
  const alone = group('Waiting for the customer', ['Pay'])
  const nested = [group('Order', []), { ...alone, parent: 'Order' }]
  for (const width of [1088, 328]) {
    const [one, two] = [await draw(machine([state('Pay')], [], [alone]), width), await draw(machine([state('Pay')], [], nested), width)]
    assert.equal(one.groups[0].headingWidth, two.groups[1].headingWidth)
  }
})

test('a region with a way back still reads from its start', async () => {
  for (const [direction, axis, sign] of [['LR', 'x', 1], ['RL', 'x', -1], ['TB', 'y', 1], ['BT', 'y', -1]]) {
    const g = await draw(machine(
      [mark('start', 'start'), state('Reading'), state('Held'), mark('end', 'end'), state('Count')],
      [
        link('start', 'Reading'), link('Reading', 'Held', 'accepted'), link('Held', 'end'),
        link('Held', 'Reading', 'expired'),
      ],
      [group('Active', []), ...regions(['start', 'Reading', 'Held', 'end'], ['Count'])],
      direction,
    ), 1088)
    const places = ['start', 'Reading', 'Held', 'end'].map((id) => sign * box(g, id)[axis])
    assert.deepEqual(places, places.toSorted((a, b) => a - b), direction + ' puts a later state first')
  }
})

test('an order too wide for one row goes on in a second one, without a detour to the end', async () => {
  const g = await draw(order, 1088)
  const upper = ['placed', 'check', 'split', 'meet', 'refunded'].map((id) => box(g, id))
  const shipping = g.groups[0]
  for (const b of upper) assert.ok(bottom(b) < shipping.y, b.id + ' is not above Shipping')
  assert.ok(right(shipping) < box(g, 'delivered').x)
  const from = box(g, 'refunded')
  const end = box(g, order.nodes.find((node) => node.mark === 'end').id)
  const back = g.routes.find((_, i) => order.edges[i].from === 'refunded').points
  assert.ok(back.every(({ x }) => x >= right(from)), 'the link runs back to the start of the row')
  assert.ok(back.every(({ y }) => y <= bottom(end) + 24), 'the link runs under the whole second row')
})

for (const direction of ['LR', 'RL', 'TB', 'BT']) {
  test(`a link to its own state keeps off the note in ${direction}`, async () => {
    const view = machine([state('A'), state('Pay'), state('B'), note('Pay')],
      [link('A', 'Pay'), link('Pay', 'Pay', 'retry'), link('Pay', 'B')], [], direction)
    const g = await draw(view, 1088)
    const [pay, sheet] = [box(g, 'Pay'), box(g, 'note 1')]
    const loop = route(g, 'Pay>Pay')
    const across = direction === 'LR' || direction === 'RL'
    if (across) assert.ok(bottom(sheet) < pay.y && loop.every(({ y }) => y >= bottom(pay)))
    else assert.ok(sheet.x > right(pay) && loop.every(({ x }) => x <= pay.x))
  })

  test(`links with text run between two regions on their right in ${direction}`, async () => {
    const view = machine([state('Pay'), state('Pack')], [link('Pay', 'Pack', 'paid'), link('Pack', 'Pay', 'again')],
      [group('Active', []), ...regions(['Pay'], ['Pack'])], direction)
    const g = await draw(view, 1088)
    const [outer, first] = g.groups
    assert.equal(g.solves, 1, 'the first arrangement failed')
    for (const { points } of g.routes) {
      const lane = Math.max(...points.map(({ x }) => x))
      assert.ok(lane > right(first) && lane < right(outer))
    }
  })
}

for (const width of [1088, 328]) {
  test('a link from above reaches a state past the note of its composite state at ' + width, async () => {
    const view = machine([state('Before'), state('Pay'), note('Active')], [link('Before', 'Pay')],
      [group('Active', ['Pay', 'note 1'])], 'TB')
    const g = await draw(view, width)
    const sheet = box(g, 'note 1')
    assert.ok(sheet.y > g.groups[0].headingY && bottom(sheet) < box(g, 'Pay').y)
    assert.ok(sheet.w >= 96, 'the note is squeezed to ' + sheet.w + ' px')
  })
}

test('a link to a state in a region ends on that state and not on the note above it', async () => {
  const view = machine([state('Start'), state('Pay'), state('Pack'), note('Pack', 1, 'One\ntwo\nthree\nfour')],
    [link('Start', 'Pack')], [group('Active', []), ...regions(['Pay'], ['Pack', 'note 1'])])
  const g = await draw(view, 1088)
  const pack = box(g, 'Pack')
  const end = route(g, 'Start>Pack').at(-1)
  assert.equal(end.x, pack.x)
  assert.ok(end.y > pack.y && end.y < bottom(pack))
})

test('notes on a phone get narrower for a lane that passes their composite state', async () => {
  const view = machine([state('Bill'), state('Pay'), note('Bill', 1, 'Can still be cancelled for free'), note('Active', 2)],
    [link('Bill', 'Pay', 'again'), link('Active', 'Pay', 'done')], [group('Active', ['Bill', 'note 1', 'note 2'])])
  const g = await draw(view, 328)
  assert.equal(g.width, 328)
})

test('a phone tries one column when the state beside a choice blocks another link', async () => {
  const view = value(parse(`stateDiagram-v2
state q <<choice>>
q --> Accepted
q --> Waiting
Accepted --> Confirmed
note left of Waiting : Verify first`))
  const g = await draw(view, 328)
  assert.equal(g.width, 328)
  assert.equal(box(g, 'Waiting').x, box(g, 'Accepted').x)
})

test('a composite state with regions grows to hold the ends of nine loops', async () => {
  const view = value(parse('stateDiagram-v2\nstate G {\nA\n--\nB\n}\n' + 'G --> G\n'.repeat(9)))
  const { groups: [outer, , last], routes } = await draw(view, 1088)
  assert.equal(bottom(outer) - bottom(last), 12)
  assert.equal(routes.length, 9)
  for (const { points } of routes)
    for (const end of [points[0], points.at(-1)])
      assert.ok(end.y >= outer.y + 16 && end.y <= bottom(outer) - 16)
})

test('regions fill the width of a composite state with twelve links into its top', async () => {
  const view = value(parse('stateDiagram-v2\ndirection TB\nstate G {\nA\n--\nB\n}\n' + 'Start --> G\n'.repeat(12)))
  const { groups: [outer, first, second] } = await draw(view, 1088)
  for (const row of [first, second])
    assert.deepEqual([row.x - outer.x, right(outer) - right(row)], [12, 12])
})

test('phone regions share both insets when only one holds another composite state', async () => {
  const view = value(parse('stateDiagram-v2\nstate G {\nstate H {\nA\n}\n--\nB\n}'))
  const { groups: [outer, first, , second] } = await draw(view, 328)
  for (const row of [first, second])
    assert.deepEqual([row.x - outer.x, right(outer) - right(row)], [8, 8])
})

test('a phone takes an incoming link past the right of both region headings', async () => {
  const view = value(parse('stateDiagram-v2\n[*] --> A\nstate G {\nA\n--\nB\n}'))
  const { groups: [outer, first, second], routes: [{ points }] } = await draw(view, 328)
  assert.deepEqual([first.headingX - first.x, second.headingX - second.x], [12, 12])
  assert.ok(points.some(({ x }) => x > right(outer)))
})

const active = [group('Active', []), ...regions(['Pay'], ['Pack'])]
const pair = [state('Pay'), state('Pack')]
const ship = { ...active[0], nodes: ['Ship'] }
const third = { ...active[2], region: { index: 3, count: 2 } }
const alone = group('Active', ['Pay'], { region: { index: 1, count: 1 } })
const refused = {
  'a note on a mark': ['note', machine([mark('stock', 'choice'), note('stock')])],
  'a note on another note': ['note', machine([state('Pay'), note('Pay'), note('note 1', 2)])],
  'a note on nothing': ['note', machine([state('Pay'), note('Pack')])],
  'a note outside the group of its state': ['note', machine([state('Pay'), note('Pay')], [], [group('Active', ['Pay'])])],
  'a link to a note': ['note', machine([state('Pay'), note('Pay')], [link('Pay', 'note 1')])],
  'a note of 201 characters': ['part', machine([state('Pay'), note('Pay', 1, 'a'.repeat(201))])],
  '21 notes': ['graph', machine([state('Pay'), ...Array.from({ length: 21 }, (_, i) => note('Pay', i + 1))])],
  'a flowchart with an attached note': ['note', { ...machine([state('Pay'), note('Pay')]), type: undefined }],
  'a state beside two regions': ['region', machine([...pair, state('Ship')], [], [ship, ...active.slice(1)])],
  'regions counted wrong': ['region', machine(pair, [], [...active.slice(0, 2), third])],
  'a region without a composite state': ['region', machine([state('Pay')], [], [alone])],
}
for (const [name, [what, view]] of Object.entries(refused)) {
  test('refuses ' + name, async () => {
    const result = await layout(view, 1088)
    assert.equal(result.ok, false)
    assert.equal(result.diagnostics[0].message, 'Invalid ' + what + ' for layout.')
  })
}

for (const direction of ['LR', 'TB'])
  test('two links from a state back to itself stay on its outline, running ' + direction, async () => {
    const source = `stateDiagram-v2\ndirection ${direction}\ns0 : Paid\ns1 : On its way\ns0 --> s0\ns0 --> s1\ns0 --> s0`
    const { boxes, routes } = value(await compile(source)).layouts.wide
    const { x, y, w, h } = boxes.find(({ id }) => id === 's0')
    for (const { points } of routes.filter(({ key }) => key.startsWith('s0>s0')))
      for (const end of [points[0], points.at(-1)])
        assert.ok(end.x >= x && end.x <= x + w && end.y >= y && end.y <= y + h, JSON.stringify(end))
  })
