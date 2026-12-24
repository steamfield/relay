/** A published sequence ties each mark to the item and participant it belongs to, in both drawings. */
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { decodeScene, encodeScene, validateScene } from '@steamfield/relay/payload'
import { value } from './fixtures.mjs'
import { scene as branches } from './sequence-blocks-fixtures.mjs'
import { scene } from './sequence-fixtures.mjs'

function changed(original, change) {
  const copy = structuredClone(original)
  change(copy)
  return copy
}

function accepts(name, input) {
  test(name, () => assert.deepEqual(value(decodeScene(value(encodeScene(input)))), input))
}

function refuses(name, original, change) {
  test('a scene refuses ' + name, () => {
    value(validateScene(original))
    const checked = validateScene(changed(original, change))
    assert.equal(checked.ok, false)
    assert.deepEqual(checked.diagnostics.map((d) => d.code), ['E_PAYLOAD'])
    assert.equal(checked.diagnostics[0].cause, undefined)
  })
}

const busy = (key, part, on) => ({ type: 'busy', key, part, on })
const bar = (id, x, y, h) => ({ id, x, y, w: 8, h })

// A second participant can be busy at the same time.
const active = changed(scene, (s) => {
  const [pay, charge, approved, paid, declined] = s.sequence.items
  s.sequence.items = [
    pay,
    busy('item-1', 'payments', true),
    busy('item-2', 'payments', true),
    charge,
    busy('item-3', 'bank', true),
    busy('item-4', 'payments', true),
    approved,
    busy('item-5', 'payments', false),
    busy('item-6', 'payments', false),
    busy('item-7', 'payments', true),
    paid,
    busy('item-8', 'payments', false),
    declined,
  ]
  s.layouts.wide.sequence.bars = [
    bar('item-1', 356, 120, 226),
    bar('item-2', 360, 140, 100),
    bar('item-3', 604, 170, 176),
    bar('item-4', 364, 190, 40),
    bar('item-7', 360, 250, 30),
  ]
  s.layouts.compact.sequence.bars = [
    bar('item-1', 159, 106, 210),
    bar('item-2', 163, 126, 92),
    bar('item-3', 269, 152, 164),
    bar('item-4', 167, 172, 36),
    bar('item-7', 163, 228, 26),
  ]
})

accepts('bars nest four pixels to the right per open bar on the same participant', active)
for (const [name, layout, i, x] of [
  ['a first bar one pixel off its line', 'wide', 0, 357],
  ['a bar on a different participant’s line', 'compact', 0, 269],
  ['a nested bar directly over its parent', 'wide', 1, 356],
  ['a bar offset by open bars on another participant', 'wide', 2, 612],
  ['a third bar shifted only once', 'compact', 3, 163],
  ['a later bar still offset for a closed bar', 'compact', 4, 167],
]) {
  refuses(name, active, (s) => (s.layouts[layout].sequence.bars[i].x = x))
}
refuses('a bar wider than eight pixels even when centered', active, (s) => {
  Object.assign(s.layouts.wide.sequence.bars[0], { x: 355, w: 10 })
})
refuses('an open bar that is not drawn', active, (s) => {
  s.layouts.compact.sequence.bars.shift()
})
refuses('two bars for the same item', active, (s) => {
  const { bars } = s.layouts.wide.sequence
  bars.push({ ...bars[0] })
})

// Keep each route horizontal and its distances correct when moving it onto a different target.
function across(route, from, to, y) {
  route.points = [{ x: from, y }, { x: to, y }]
  route.distances = [0, Math.abs(to - from)]
  route.label = { x: (from + to) / 2, y: y - 10 }
}

const created = changed(scene, (s) => {
  s.sequence.items.unshift({ type: 'create', key: 'item-1', part: 'payments' })
  const { wide, compact } = s.layouts
  wide.boxes[1].y = 96
  wide.sequence.lines[1].top = 144
  across(wide.routes[0], 112, 280, 120)
  // Small names hang under their message, which ends where the line starts.
  compact.boxes[1].y = 115
  compact.sequence.lines[1].top = 106
})

accepts('the first message reaches the new name and later messages meet its line', created)
refuses('a later message arriving on the created name’s other side', created, (s) => {
  across(s.layouts.wide.routes[2], 608, 440, 120)
})
refuses('a reply leaving from the created name', created, (s) => {
  across(s.layouts.compact.routes[3], 113, 53, 106)
})
refuses('a small created name with no room for the head of its message', created, (s) => {
  s.layouts.compact.boxes[1].y = 60
  across(s.layouts.compact.routes[0], 53, 163, 106)
})
refuses('a line that starts above a name nobody created', scene, (s) => {
  s.layouts.compact.boxes[1].y = 115
  s.layouts.compact.sequence.lines[1].top = 106
})
refuses('a creation message ending below the new name on its line', created, (s) => {
  across(s.layouts.wide.routes[0], 112, 360, 150)
})

// The last message involving Checkout is in the first branch. Another participant speaks after it.
const ended = changed(branches, (s) => {
  const [approved, declined] = s.sequence.items[2].branches
  approved.items.splice(1, 0, { type: 'end', key: 'item-4', part: 'checkout' })
  declined.items.unshift({ type: 'end', key: 'item-5', part: 'bank' })
  const { wide, compact } = s.layouts
  const cross = (line, bottom, x, ...lines) => Object.assign(line, { bottom, ended: { x, y: bottom + 4, lines } })
  cross(wide.sequence.lines[0], 314, 126, 'Checkout ends')
  cross(wide.sequence.lines[2], 426, 622, 'Card provider', 'ends')
  cross(compact.sequence.lines[0], 288, 67, 'Checkout ends')
  cross(compact.sequence.lines[2], 396, 180, 'Card provider', 'ends')
})

accepts('crosses stop at the last message received or sent by each participant', ended)
refuses('other words beside a cross', ended, (s) => {
  s.layouts.wide.sequence.lines[0].ended.lines = ['Payments ends']
})
refuses('words beside a cross below the drawing', ended, (s) => {
  s.layouts.compact.sequence.lines[2].ended.y = 440
})
refuses('an incoming line continuing to the last message of another participant', ended, (s) => {
  s.layouts.wide.sequence.lines[0].bottom = 426
})
refuses('a cross one pixel below the last outgoing message', ended, (s) => {
  s.layouts.compact.sequence.lines[2].bottom = 397
})
const endedOnBar = changed(ended, (s) => {
  s.sequence.items.unshift(busy('item-6', 'checkout', true))
  const { wide, compact } = s.layouts
  wide.sequence.bars = [bar('item-6', 108, 100, 214)]
  compact.sequence.bars = [bar('item-6', 49, 96, 192)]
  across(wide.routes[3], 360, 116, 314)
  across(compact.routes[3], 163, 57, 288)
})
refuses('a cross before the last message even when its arrow meets a bar', endedOnBar, (s) => {
  s.layouts.wide.sequence.lines[0].bottom = 313
})

function boxed(label, headingWidth) {
  return changed(scene, (s) => {
    s.nodes[1].group = 'box-1'
    s.groups = [{ id: 'box-1', label, inside: null, nodes: ['payments'] }]
    const { wide, compact } = s.layouts
    wide.boxes[1].y = 40
    wide.sequence.lines[1].top = 88
    wide.groups = [{
      id: 'box-1', x: 272, y: 12, w: 182, h: 92, headingX: 286, headingY: 17, headingWidth,
    }]
    compact.boxes[1].y = 36
    compact.sequence.lines[1].top = 82
    compact.groups = [{
      id: 'box-1', x: 105, y: 12, w: 122, h: 90, headingX: 119, headingY: 17, headingWidth,
    }]
  })
}

accepts('an unnamed box takes no room for a heading', boxed('', 0))
refuses('a named box with no room for its heading', boxed('Shop', 40), (s) => {
  s.layouts.compact.groups[0].headingWidth = 0
})
refuses('a heading width on an unnamed box', boxed('Shop', 40), (s) => {
  s.groups[0].label = ''
})
