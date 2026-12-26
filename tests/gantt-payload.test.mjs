/** A plan's scene, its entry in the index, and the data its page's script reads. */
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { decodeIndex, encodeIndex, validateScene } from '@steamfield/relay/payload'
import { readPlan } from '../dist/payload/plan-data.js'
import { encodePlan } from '../dist/payload/plan-wire.js'
import flowchart from './fixtures/scenes/scene.json' with { type: 'json' }
import { value } from './fixtures.mjs'
import { longPlan, plan } from './gantt-fixtures.mjs'

function changed(original, change) {
  const copy = structuredClone(original)
  change(copy)
  return copy
}

const accepted = (input) => assert.deepEqual(value(validateScene(structuredClone(input))), input)

/** The problem is at `place` or at something in it, so a rule can name a field or what holds it. */
function refused(result, place) {
  assert.equal(result.ok, false)
  assert.deepEqual(result.diagnostics.map((d) => d.code), ['E_PAYLOAD'])
  const [{ location, cause }] = result.diagnostics
  assert.equal(cause, undefined)
  const within = location === place || location.startsWith(place + '.') || location.startsWith(place + '[')
  assert.ok(within, location + ' is not in ' + place)
}

function rejects(what, original, cases) {
  for (const [name, place, change] of cases)
    test(what + ' refuses ' + name, () => {
      value(validateScene(original))
      refused(validateScene(changed(original, change)), place)
    })
}

const drawings = (s) => Object.values(s.layouts)
const eachPlan = (s, change) => drawings(s).forEach((layout) => change(layout.plan))

/** 5 days of 28, at 24.25 px a day on a wide drawing and 10.57 on a phone, each bar 1 px inside its dates. */
const fiveDays = {
  from: '2027-01-04', to: '2027-01-09', first: '2027-01-04', last: '2027-02-01', wide: [385, 119], phone: [13, 51],
}

/** A drawing of tasks one under another, in sections with this many each. */
function drawn(groups, dates, phone) {
  const [left, right, pitch, stripY, h] = phone ? [12, 308, 90, 44, 28] : [384, 1063, 40, 0, 30]
  const [x, w] = phone ? dates.phone : dates.wide
  const strip = (y) => ({ x: left, y, w: right - left, h })
  const bar = (y) => ({ x, y: y + h / 2 - 9, w, h: 18 })
  const layout = { width: phone ? 328 : 1088, solves: 0, boxes: [], routes: [], groups: [] }
  const rows = []
  const sections = []
  let top = 260
  for (const { id, nodes } of groups) {
    const height = 38 + pitch * nodes.length
    layout.groups.push({
      id, x: 1, y: top, w: layout.width - 8, h: height, headingX: 14, headingY: top + 21, headingWidth: 50,
    })
    for (const [i, task] of nodes.entries()) {
      const y = top + 38 + pitch * i
      const name = { x: 14, y: y + 14, lines: [task] }
      const when = phone
        ? { x: 14, y: y + 33, lines: ['4 to 8 January'], anchor: 'start' }
        : { x: 370, y: y + 14, lines: ['4 to 8 Jan'], anchor: 'end' }
      rows.push({ id: task, name, when, strip: strip(y + stripY), bar: bar(y + stripY) })
      const size = { x: 12, y, w: right - 12, h: stripY + h }
      const text = { titleY: 14, lines: [task], subtitle: [], detailY: size.h, details: [], rows: [] }
      layout.boxes.push({ id: task, ...size, ...text })
    }
    const when = { x: 14, y: top + 47, lines: [nodes.length + ' tasks, 4 to 8 January'] }
    const closed = { height: 60, when, strip: strip(top + 58), bar: bar(top + 58) }
    sections.push({ group: id, top, bottom: top + height + 18, open: false, closed })
    top += height + 18
  }
  const { first, last } = dates
  const axis = { left, right, first, last, dates: [{ x: left, label: '4 Jan 2027' }], datesY: 14, todayY: 34 }
  layout.height = top + 20
  layout.plan = { ...axis, markers: [], off: [], rows, ...(phone && rows.length > 12 && { sections }) }
  return layout
}

/** A plan with sections of these sizes, whose tasks all have the same dates. */
function planOf(sizes, dates = fiveDays) {
  let count = 0
  const groups = sizes.map((size, i) => ({
    id: 'section ' + (i + 1),
    label: 'Part ' + (i + 1),
    nodes: Array.from({ length: size }, () => 'task' + ++count),
    inside: null,
  }))
  const tasks = groups.flatMap(({ id: group, nodes }) => nodes.map((id) => ({ id, group })))
  return {
    ...plan.scene,
    nodes: tasks.map(({ id, group }) => ({ ...plan.scene.nodes[0], id, label: id, group })),
    edges: [],
    groups,
    plan: { tasks: tasks.map(({ id }) => ({ id, from: dates.from, to: dates.to })) },
    layouts: { wide: drawn(groups, dates, false), compact: drawn(groups, dates, true) },
  }
}

/** 09:00 to 17:00 in a chart from 08:00 to 18:00. */
const hours = changed(
  planOf([1], {
    from: '2027-01-11T09:00:00.000',
    to: '2027-01-11T17:00:00.000',
    first: '2027-01-11T08:00:00.000',
    last: '2027-01-11T18:00:00.000',
    wide: [453, 541],
    phone: [43, 234],
  }),
  (s) => (s.plan.times = true),
)

// What a plan can say

test('a plan of ten tasks is accepted, and so is one of 26 with sections and a marker', () => {
  accepted(plan.scene)
  accepted(longPlan.scene)
})
test('a plan with times is accepted', () => accepted(hours))
test('tasks before the first section are a piece of a long plan without a name', () => {
  accepted(changed(longPlan.scene, (s) => {
    for (const task of s.nodes.slice(0, 5)) task.group = null
    s.groups.shift()
    for (const { groups } of drawings(s)) groups.shift()
    Object.assign(s.layouts.compact.plan.sections[0], { group: null, open: true })
  }))
})
for (const setting of [{ today: false }, { without: 'year' }, { without: 'date' }])
  test('a plan with ' + JSON.stringify(setting) + ' keeps no room for today', () => {
    accepted(changed(plan.scene, (s) => {
      Object.assign(s.plan, setting)
      eachPlan(s, (p) => delete p.todayY)
    }))
  })
test('a week can start on any other day than Monday', () => {
  for (const week of [0, 6]) accepted(changed(plan.scene, (s) => (s.plan.week = week)))
})
test('a task can hold a diagram and have an address', () => {
  accepted(changed(plan.scene, (s) => {
    s.nodes[0].inside = { type: 'flowchart', count: 3 }
    s.nodes[1].href = 'https://example.com/provider'
  }))
})

/** Gives the first task a line about what it changes, with this many parts. */
function leads(s, count) {
  const ids = Array.from({ length: count }, (_, i) => 'part' + (i + 1))
  s.plan.tasks[0].changes = {
    view: 'shop.payments',
    parts: ids.map((id) => ({ id, name: 'Name of ' + id })),
    place: 'Payments',
    paths: ids.map((id) => ({ path: 'shop.payments.' + id, name: 'Name of ' + id })),
  }
  const listed = ids.map((id) => 'Name of ' + id)
  const names = listed.length > 1 ? listed.slice(0, -1).join(', ') + ' and ' + listed.at(-1) + ' in ' : ''
  const lines = ['Changes ' + names + 'Payments']
  eachPlan(s, ({ rows }) => (rows[0].changes = { x: 16, y: rows[0].name.y + 5, lines }))
}
test('a task can change six parts', () => accepted(changed(plan.scene, (s) => leads(s, 6))))
test('a task can change a whole diagram, which has no parts to name', () => {
  accepted(changed(plan.scene, (s) => {
    leads(s, 0)
    Object.assign(s.plan.tasks[0].changes, { view: 'shop.payments', paths: [{ path: 'shop.payments', name: 'Payments' }] })
  }))
})
rejects('a plan', changed(plan.scene, (s) => leads(s, 6)), [
  ['a task that changes seven parts', '$.plan.tasks[0].changes', (s) => leads(s, 7)],
  ['a change in a view whose path isn’t one', '$.plan.tasks[0].changes', (s) => {
    s.plan.tasks[0].changes.view = 'shop..payments'
  }],
  ['a path to a part it doesn’t name', '$.plan.tasks[0].changes.parts', (s) => {
    s.plan.tasks[0].changes.paths[0].path = 'shop.payments.bank.fees'
  }],
  ['a phone that names another part', '$.layouts.compact.plan.rows[0].changes', (s) => {
    s.layouts.compact.plan.rows[0].changes.lines = ['Changes Bank']
  }],
])

// Tasks and their dates

const first = '$.plan.tasks[0]'
rejects('a plan', plan.scene, [
  ['a drawing of a plan without the plan', '$', (s) => delete s.plan],
  ['a field it doesn’t know', '$.plan', (s) => (s.plan.late = true)],
  ['a task with a field it doesn’t know', first, (s) => (s.plan.tasks[0].late = true)],
  ['a node without its task', '$.plan', (s) => s.plan.tasks.pop()],
  ['tasks in another order than the nodes', '$.plan', (s) => s.plan.tasks.reverse()],
  ['a task that isn’t a node', '$.plan', (s) => (s.plan.tasks[0].id = 'refunds')],
  ['30 February', first, (s) => (s.plan.tasks[0].to = '2027-02-30')],
  ['a day without its zeros', first, (s) => (s.plan.tasks[0].from = '2027-1-4')],
  ['a time in a plan of days', first, (s) => (s.plan.tasks[0].from = '2027-01-04T00:00:00.000')],
  ['a task that ends before it starts', first, (s) => {
    Object.assign(s.plan.tasks[0], { from: '2027-01-09', to: '2027-01-04' })
  }],
  ['a task that ends when it starts', first, (s) => (s.plan.tasks[0].to = '2027-01-04')],
  ['a key date that lasts a day', '$.plan.tasks[2]', (s) => (s.plan.tasks[2].to = '2027-01-26')],
  ['a status Relay doesn’t draw', first, (s) => (s.plan.tasks[0].status = 'late')],
  ['a mark that says it doesn’t apply', first, (s) => (s.plan.tasks[0].critical = false)],
  ['a day off that doesn’t exist', '$.plan.off', (s) => (s.plan.off[0].to = '2027-02-30')],
  ['an eighth day of the week', '$.plan.week', (s) => (s.plan.week = 7)],
])
rejects('a plan with times', hours, [
  ['a day without a time', first, (s) => (s.plan.tasks[0].to = '2027-01-12')],
  ['a time that isn’t written in full', first, (s) => (s.plan.tasks[0].to = '2027-01-11T17:00')],
  ['25 o’clock', first, (s) => (s.plan.tasks[0].to = '2027-01-11T25:00:00.000')],
  ['times it doesn’t say it has', '$.plan', (s) => delete s.plan.times],
  ['a chart that starts on a day without a time', '$.layouts', (s) => {
    s.layouts.wide.plan.first = '2027-01-11'
  }],
])
rejects('a plan with a marker', longPlan.scene, [
  ['a marker on 31 June', '$.plan.markers', (s) => (s.plan.markers[0].at = '2027-06-31')],
  ['a marker with a time in a plan of days', '$.plan.markers', (s) => {
    s.plan.markers[0].at = '2027-07-01T00:00:00.000'
  }],
])

// Everything else about a plan is at rest

rejects('a plan', plan.scene, [
  ['a story', '$.story', (s) => (s.story = structuredClone(flowchart.story))],
  ['a phone’s view of a step', '$.focus', (s) => (s.focus = [{ nodes: ['retries'], routes: [], steps: ['one'] }])],
  ['a transcript', '$.transcript', (s) => {
    s.transcript = [{ id: 'one', caption: 'One', events: [], outcome: 'Done' }]
  }],
  ['a task that has a state', '$.nodes[0]', (s) => (s.nodes[0].status = true)],
  ['a task with an owner', '$.nodes[2]', (s) => (s.nodes[2].owners = ['provider'])],
  ['a task that is a status board', '$.nodes', (s) => {
    s.nodes[2].rows = ['provider']
    s.nodes[1].status = true
    for (const { boxes } of drawings(s))
      boxes[2].rows = [{ id: 'provider', y: 5, h: 10, lines: ['Move to the new card provider'] }]
  }],
  ['a task with another shape', '$.nodes[0]', (s) => (s.nodes[0].shape = 'round')],
  ['a task with a job, which would give it a color', '$.nodes[0]', (s) => (s.nodes[0].kind = 'queue')],
  ['a task from another diagram', '$.nodes[0]', (s) => (s.nodes[0].outside = true)],
])

rejects('a flowchart', value(validateScene(flowchart)), [
  ['a plan', '$', (s) => {
    s.plan = { tasks: s.nodes.map(({ id }) => ({ id, from: '2027-01-04', to: '2027-01-09' })) }
  }],
  ['a drawing of a plan', '$.layouts.wide', (s) => (s.layouts.wide.plan = structuredClone(plan.wide.plan))],
])

// Both drawings agree with the dates

const wide = '$.layouts.wide.plan'
const compact = '$.layouts.compact.plan'
const wideRow = (s, i) => s.layouts.wide.plan.rows[i]
const phoneRow = (s, i) => s.layouts.compact.plan.rows[i]
rejects('a drawing of a plan', plan.scene, [
  ['a link', '$.layouts.wide.routes', (s) => {
    s.layouts.wide.routes = [
      { key: 'provider>old', points: [{ x: 700, y: 131 }, { x: 700, y: 154 }], label: null, distances: [0, 23] },
    ]
  }],
  ['no rows at all', '$.layouts.wide', (s) => delete s.layouts.wide.plan],
  ['a task without a row', wide, (s) => s.layouts.wide.plan.rows.pop()],
  ['rows in another order than the tasks', compact, (s) => s.layouts.compact.plan.rows.reverse()],
  ['a row with another task’s name', wide, (s) => (wideRow(s, 0).name.lines = ['Save carts for later'])],
  ['a check on a task that isn’t done', wide, (s) => (wideRow(s, 1).check = { x: 580, y: 125 })],
  ['bars that end a day after their task does', '$.layouts', (s) => (s.plan.tasks[3].to = '2027-01-13')],
  ['bars that start a day before their task does', '$.layouts', (s) => (s.plan.tasks[3].from = '2027-01-05')],
  ['a bar 4 px from its dates', wide, (s) => (wideRow(s, 4).bar.x += 4)],
  ['a bar on a phone 4 px too long', compact, (s) => (phoneRow(s, 4).bar.w += 4)],
  ['a key date at its midnight instead of the middle of its day', wide, (s) => (wideRow(s, 2).bar.x = 715)],
  ['a bar of 8 px for a task of two weeks', wide, (s) => (wideRow(s, 1).bar.w = 8)],
  ['a bar below its strip', wide, (s) => (wideRow(s, 1).bar.y += 30)],
  ['a strip that starts after the others', wide, (s) => {
    Object.assign(wideRow(s, 4).strip, { x: 484, w: 579 })
  }],
  ['strips that overlap', compact, (s) => {
    phoneRow(s, 1).strip.y = phoneRow(s, 0).strip.y + 10
    phoneRow(s, 1).bar.y = phoneRow(s, 0).bar.y + 10
  }],
  ['a last day before its first', '$.layouts', (s) => (s.layouts.wide.plan.last = '2027-01-03')],
  ['a left edge that isn’t left of the right one', wide, (s) => (s.layouts.wide.plan.left = 1063)],
  ['days off past the end of the strips', wide, (s) => (s.layouts.wide.plan.off[5].w = 60)],
  ['no room for today', wide, (s) => delete s.layouts.wide.plan.todayY],
])

rejects('a drawing of a plan', longPlan.scene, [
  ['a bar of 8 px in the wrong place', wide, (s) => (wideRow(s, 1).bar.x += 12)],
  ['a plan without its marker', wide, (s) => (s.layouts.wide.plan.markers = [])],
  ['a marker on another day', wide, (s) => (s.layouts.wide.plan.markers[0].x += 20)],
])

test('a plan has the same first and last day at both widths', () => {
  const four = planOf([1])
  accepted(four)
  // Five weeks at 8.46 px a day, where this bar is right.
  const five = planOf([1], { ...fiveDays, last: '2027-02-08', wide: [385, 95], phone: [13, 40] })
  accepted(five)
  const mixed = { ...four, layouts: { wide: four.layouts.wide, compact: five.layouts.compact } }
  refused(validateScene(mixed), '$.layouts')
})

const pieces = (s) => s.layouts.compact.plan.sections
rejects('a long plan on a phone', longPlan.scene, [
  ['no sections', compact, (s) => delete s.layouts.compact.plan.sections],
  ['a gap between two sections', compact, (s) => (pieces(s)[0].bottom -= 10)],
  ['two sections that overlap', compact, (s) => (pieces(s)[1].top -= 10)],
  ['tasks in no section', compact, (s) => pieces(s).pop()],
  ['sections out of order', compact, (s) => pieces(s).reverse()],
  ['one section twice', compact, (s) => (pieces(s)[1].group = 'section 1')],
  ['a section with the tasks of another', compact, (s) => {
    Object.assign(pieces(s)[0], { group: 'section 2' })
    Object.assign(pieces(s)[1], { group: 'section 1' })
  }],
  ['a section that stops above its last task', compact, (s) => {
    pieces(s)[0].bottom = 460
    pieces(s)[1].top = 460
  }],
  ['an unfinished section that says it’s done', compact, (s) => (pieces(s)[1].closed.status = 'done')],
  ['a finished section without its check', compact, (s) => delete pieces(s)[0].closed.check],
])

// Limits

const twelve = Array(12).fill(5)
const full = planOf(twelve)
/** Links each task to the next, then to the one after that, and so on. */
function linked(s, count) {
  const pairs = [1, 2].flatMap((gap) => s.nodes.slice(gap).map(({ id }, i) => [s.nodes[i].id, id]))
  s.edges = pairs.slice(0, count).map(([from, to]) => ({ ...plan.scene.edges[0], id: from + '>' + to, from, to }))
}
test('60 tasks in 12 sections with 100 links are accepted', () => accepted(changed(full, (s) => linked(s, 100))))
rejects('a plan', full, [
  ['a 61st task', '$.nodes', (s) => Object.assign(s, planOf([...twelve.slice(1), 6]))],
  ['a 13th section', '$.groups', (s) => Object.assign(s, planOf(Array(13).fill(4)))],
  ['a 101st link', '$.edges', (s) => linked(s, 101)],
])

const one = planOf([1])
/** Marks the middle of 11 January this many times, each name on a line of its own. */
function marked(s, count, label = 'Summer sale') {
  s.plan.markers = Array.from({ length: count }, () => ({ label, at: '2027-01-11' }))
  for (const [{ plan: drawing }, x] of [[s.layouts.wide, 566], [s.layouts.compact, 91]])
    drawing.markers = s.plan.markers.map((_, i) => ({
      x, label: { x: x + 5, y: 54 + 20 * i, text: label, anchor: 'start' },
    }))
}
function called(s, label) {
  s.nodes[0].label = label
  for (const layout of drawings(s)) {
    layout.boxes[0].lines = [label]
    layout.plan.rows[0].name.lines = [label]
  }
}
function subtitled(s, text) {
  s.nodes[0].subtitle = text
  for (const { boxes, plan: { rows } } of drawings(s)) {
    boxes[0].subtitle = [text]
    rows[0].subtitle = { x: 14, y: rows[0].name.y + 12, text }
  }
}
for (const [what, change, most, place] of [
  // The plan and both drawings have the markers, so any of them can be the first to be refused.
  ['markers', marked, 8, '$'],
  ['characters in the name of a marker', (s, n) => marked(s, 1, 'm'.repeat(n)), 80, '$'],
  ['characters in the name of a task', (s, n) => called(s, 'n'.repeat(n)), 80, '$.nodes[0]'],
  ['characters in the name of a section', (s, n) => (s.groups[0].label = 's'.repeat(n)), 80, '$.groups[0]'],
  ['characters in a subtitle', (s, n) => subtitled(s, 'a'.repeat(n)), 40, '$.nodes[0]'],
])
  test(`a plan can have ${most} ${what}, and no more`, () => {
    accepted(changed(one, (s) => change(s, most)))
    refused(validateScene(changed(one, (s) => change(s, most + 1))), place)
  })

test('a plan can cover 100 years, and not a day more', () => {
  const century = (to) => planOf([1], {
    from: '1950-01-01', to, first: '1950-01-01', last: to, wide: [385, 677], phone: [13, 294],
  })
  accepted(century('2050-01-01'))
  refused(validateScene(century('2050-01-02')), '$')
})

// The index

const opening = changed(value(validateScene(flowchart)), (s) => (s.nodes[0].inside = { type: 'gantt', count: 60 }))
rejects('a flowchart', opening, [
  ['a part that opens 61 tasks', '$.nodes[0].inside', (s) => (s.nodes[0].inside.count = 61)],
])

/** A shop whose launch opens to this plan. */
const indexOf = ({ nodes, groups }) => ({
  version: 1,
  scope: 'shop',
  views: [
    {
      figureId: 'shop-v0', path: 'shop', title: 'Shop', groups: [],
      edges: [{ id: 'bank>launch', from: 'bank', to: 'launch' }],
      nodes: [
        { id: 'launch', inside: { type: 'gantt', count: nodes.length }, outside: false },
        { id: 'bank', inside: null, outside: false },
      ],
    },
    {
      figureId: 'shop-v1', path: 'shop.launch', title: 'Launch', type: 'gantt', edges: [],
      nodes: nodes.map(({ id }) => ({ id, inside: null, outside: false })),
      groups: groups.map(({ id, nodes }) => ({ id, nodes, inside: null })),
    },
  ],
})
const indexed = (input) => assert.deepEqual(value(decodeIndex(value(encodeIndex(structuredClone(input))))), input)

test('the index carries a plan inside a part, without its links', () => indexed(indexOf(plan.scene)))
test('the index carries a plan at its limits', () => indexed(indexOf(full)))
test('a task called like a neighbor of the part around its plan is an ordinary task', () => {
  indexed(changed(indexOf(planOf([2])), ({ views: [, launch] }) => {
    launch.nodes[0].id = 'bank'
    launch.groups[0].nodes[0] = 'bank'
  }))
})
test('the index carries a plan whose task opens a system', () => {
  indexed({
    version: 1,
    scope: 'plan',
    views: [
      {
        figureId: 'plan-v0', path: 'plan', title: 'Checkout rebuild', type: 'gantt', groups: [], edges: [],
        nodes: [{ id: 'provider', inside: { type: 'flowchart', count: 1 }, outside: false }],
      },
      {
        figureId: 'plan-v1', path: 'plan.provider', title: 'Provider', groups: [], edges: [],
        nodes: [{ id: 'bank', inside: null, outside: false }],
      },
    ],
  })
})

const tasks = '$.views[1].nodes'
for (const [name, place, change] of [
  ['a link between tasks', '$.views[1].edges', ([, launch]) => {
    launch.edges.push({ id: 'provider>old', from: 'provider', to: 'old' })
  }],
  ['a task from outside', tasks, ([, launch]) => (launch.nodes[0].outside = true)],
  ['a task that is what its plan is inside', tasks, ([, launch]) => (launch.nodes[0].self = true)],
  ['a task that is a part of the system', tasks, ([, launch]) => {
    launch.nodes.push({ id: 'bank', inside: null, outside: true, same: 'shop.bank' })
  }],
  ['a wrong count of tasks', '$.views', ([shop]) => (shop.nodes[0].inside.count = 9)],
  ['a plan that doesn’t say its type', '$.views', ([, launch]) => delete launch.type],
  ['a 61st task', tasks, (views) => (views[1] = indexOf(planOf([...twelve.slice(1), 6])).views[1])],
  ['a 13th section', '$.views[1].groups', (views) => (views[1] = indexOf(planOf(Array(13).fill(4))).views[1])],
])
  test('the index refuses ' + name, () => {
    const original = indexOf(plan.scene)
    indexed(original)
    const input = changed(original, ({ views }) => change(views))
    refused(encodeIndex(input), place)
    refused(decodeIndex(JSON.stringify(input)), place)
  })

// What the page's script reads

const data = {
  version: 1,
  path: 'checkout',
  title: 'Checkout rebuild',
  today: { first: '2027-01-04', last: '2027-02-15', wide: [384, 1063], compact: [12, 308] },
  tasks: [
    {
      id: 'provider',
      name: 'Move to the new card provider',
      when: '11 to 22 January',
      view: 'shop',
      parts: [{ id: 'payments', name: 'Payments' }, { id: 'bank', name: 'Card provider' }],
      paths: ['shop.payments', 'shop.bank'],
    },
    {
      id: 'dates',
      name: 'Show delivery dates',
      when: '14 to 27 January',
      view: 'shop.orders',
      parts: [{ id: 'delivery', name: 'Delivery' }],
      place: 'Orders',
      paths: ['shop.orders.delivery'],
    },
  ],
}
const survives = (input) => {
  assert.deepEqual(readPlan(value(encodePlan(structuredClone(input)))), { ok: true, value: input })
}
const { today, ...undated } = data

for (const [name, input] of [
  ['what its tasks change and where today goes', data],
  ['no line for today', undated],
  ['an empty title', { ...data, title: '' }],
  ['no task that changes anything', { ...data, tasks: [] }],
  ['a task that changes a whole diagram', changed(data, ({ tasks }) => {
    Object.assign(tasks[0], { parts: [], place: 'Shop', paths: ['shop'] })
  })],
  ['times', changed(data, ({ today }) => {
    Object.assign(today, { first: '2027-01-11T08:00:00.000', last: '2027-01-11T18:00:00.000' })
  })],
  ['a dot and a letter outside ASCII in its paths', changed(data, (d) => {
    d.path = 'caf%C3%A9'
    Object.assign(d.tasks[1], { view: 'shop.api%2Ev2', paths: ['shop.api%2Ev2.delivery'] })
  })],
  // A character outside the basic plane counts as one, as it does in a scene.
  ['an 80-character task and 300-character names', changed(data, (d) => {
    d.title = '🌳'.repeat(300)
    Object.assign(d.tasks[1], { name: 'n'.repeat(80), place: 'p'.repeat(300) })
    d.tasks[1].parts[0].name = 'd'.repeat(300)
  })],
])
  test('a page’s data survives writing and reading with ' + name, () => survives(input))

const many = (count, make) => Array.from({ length: count }, (_, i) => make(i + 1))
const fullData = changed(data, (d) => {
  d.tasks = many(60, (i) => ({
    ...data.tasks[0],
    id: 'task' + i,
    parts: many(6, (n) => ({ id: 'part' + n, name: 'Part ' + n })),
    paths: many(6, (n) => 'shop.part' + n),
  }))
})
test('a page’s data can hold 60 tasks with six parts each', () => survives(fullData))

test('names in a page’s data can’t close its script', () => {
  const input = changed(data, (d) => {
    d.title = '</script><script>bad()</script>'
    d.tasks[0].name = '<!--<script>&\u2028\u2029'
  })
  assert.doesNotMatch(value(encodePlan(input)), /[<>&\u2028\u2029]/)
  survives(input)
})

function unreadable(original, cases) {
  for (const [name, change] of cases)
    test('a page’s data is refused with ' + name, () => {
      survives(original)
      const input = changed(original, change)
      assert.deepEqual(readPlan(JSON.stringify(input)), { ok: false })
      refused(encodePlan(input), '$')
    })
}
const long = 'x'.repeat(81)
unreadable(data, [
  ['a second version', (d) => (d.version = 2)],
  ['no version', (d) => delete d.version],
  ['a field it doesn’t know', (d) => (d.late = true)],
  ['a field it doesn’t know in a task', (d) => (d.tasks[0].href = 'javascript:bad()')],
  ['a field it doesn’t know in a part', (d) => (d.tasks[0].parts[0].href = 'javascript:bad()')],
  ['a field it doesn’t know for today', (d) => (d.today.now = '2027-01-12')],
  ['no title at all', (d) => delete d.title],
  ['a title that isn’t text', (d) => (d.title = 7)],
  ['a title of 301 characters', (d) => (d.title = 'x'.repeat(301))],
  ['a task’s name of 81 characters', (d) => (d.tasks[0].name = long)],
  ['dates of 81 characters', (d) => (d.tasks[0].when = long)],
  ['a part’s name of 301 characters', (d) => (d.tasks[0].parts[0].name = 'x'.repeat(301))],
  ['a place of 301 characters', (d) => (d.tasks[1].place = 'x'.repeat(301))],
  ['a plan at a path that isn’t one', (d) => (d.path = 'checkout.')],
  ['a view at a path that isn’t one', (d) => (d.tasks[0].view = 'shop payments')],
  ['a broken escape in a path', (d) => (d.tasks[0].paths[0] = 'shop.%zz')],
  ['a second spelling of a path', (d) => (d.tasks[0].paths[0] = 'shop.api%2ev2')],
  ['a path to a part it doesn’t name', (d) => (d.tasks[0].paths[1] = 'shop.carts.saved')],
  ['tasks that aren’t a list', (d) => (d.tasks = { length: 0 })],
  ['a list where a task belongs', (d) => (d.tasks[0] = [])],
  ['nothing where a task belongs', (d) => (d.tasks[0] = null)],
  ['a number for the ID of a part', (d) => (d.tasks[0].parts[0].id = 7)],
  ['two tasks with one ID', (d) => (d.tasks[1].id = 'provider')],
  ['nothing for today', (d) => (d.today = null)],
  ['only a wide drawing for today', (d) => delete d.today.compact],
  ['one edge for today', (d) => d.today.wide.pop()],
  ['three edges for today', (d) => d.today.wide.push(1070)],
  ['a left edge at the right one', (d) => (d.today.compact = [308, 308])],
  ['an edge that isn’t a number', (d) => (d.today.wide[0] = '384')],
  ['a first day that doesn’t exist', (d) => (d.today.first = '2026-02-30')],
  ['a last day that doesn’t exist', (d) => (d.today.last = '2027-02-30')],
  ['a last day at the first', (d) => (d.today.last = '2027-01-04')],
])
unreadable(fullData, [
  ['61 tasks', (d) => d.tasks.push({ ...d.tasks[0], id: 'task61' })],
  ['seven parts for a task', (d) => d.tasks[0].parts.push({ id: 'part7', name: 'Part 7' })],
  ['seven paths for a task', (d) => d.tasks[0].paths.push('shop.part7')],
])

const text = JSON.stringify(data)
for (const [name, broken] of [
  ['a prototype of its own', text.replace('{', '{"__proto__":{"late":true},')],
  ['a prototype in a task', text.replace('{"id":"provider"', '{"__proto__":{"late":true},"id":"provider"')],
  ['a prototype that has all its fields', '{"__proto__":' + text + '}'],
  ['its end missing', text.slice(0, -1)],
  ['nothing in it', ''],
  ['a list around it', '[' + text + ']'],
  ['null', 'null'],
])
  test('the text of a page’s data is refused with ' + name, () => {
    assert.deepEqual(readPlan(text), { ok: true, value: data })
    assert.deepEqual(readPlan(broken), { ok: false })
  })

test('a page’s data isn’t written from fields it only inherits', () => {
  survives(data)
  refused(encodePlan(Object.create(data)), '$')
})
