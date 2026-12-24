/** Plans the approved mocks don't have: long names, narrow columns, close markers, and views layout refuses. */
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { compile } from '@steamfield/relay'
import { layout } from '@steamfield/relay/layout'
import { parse, toView } from '@steamfield/relay/source'
import { prepare } from '../dist/core/prepare.js'
import { value } from './fixtures.mjs'
import { longPlan, plan } from './gantt-fixtures.mjs'

const draw = async (view, width) => value(await layout(view, width))
const right = ({ x, w }) => x + w
const bottom = ({ y, h }) => y + h

/** The ten-task plan with changes made to a copy. */
function changed(change) {
  const view = structuredClone(plan.view)
  change(view)
  return view
}

/** A plan with times of day, one task for each pair. */
const timed = (...times) => ({
  ...plan.view,
  nodes: plan.view.nodes.slice(0, times.length).map((node) => ({ ...node, group: null })),
  groups: [],
  edges: [],
  plan: { times: true, tasks: times.map(([from, to], i) => ({ id: plan.view.nodes[i].id, from, to })) },
})

test('the ten-task plan has the bars, days off and section outlines of the mock on a phone', async () => {
  const drawn = await draw(plan.view, 328)
  assert.deepEqual(drawn.plan, plan.phone.plan)
  assert.deepEqual(drawn.boxes, plan.phone.boxes)
  assert.deepEqual([drawn.width, drawn.height], [328, 1168])
  assert.deepEqual(drawn.groups.map(({ y, h }) => [y, h]), [[46, 322], [384, 322], [722, 430]])
})

for (const width of [800, 640])
  test(`the line of one marker passes no other marker’s name at ${width} px`, async () => {
    const view = changed((v) => (v.plan.markers = [
      { label: 'Start of sale', at: '2027-01-12' },
      { label: 'First orders', at: '2027-01-14' },
      { label: 'The winter sale ends in every shop', at: '2027-01-29' },
      { label: 'Board meeting', at: '2027-02-13' },
    ]))
    const { markers } = (await draw(view, width)).plan
    // Wider than any browser draws these names at 13 px.
    const span = ({ label: { x, text, anchor } }) => {
      const w = text.length * 7
      return anchor === 'start' ? [x, x + w] : [x - w, x]
    }
    for (const above of markers)
      for (const below of markers) {
        if (above.label.y >= below.label.y) continue
        const [from, to] = span(below)
        assert.ok(above.x < from || above.x > to, above.label.text + ' crosses ' + below.label.text)
      }
  })

test('a marker with no room for its name on either side keeps the whole name in the drawing', async () => {
  const text = 'The big summer sale starts in shops'
  const { width, plan: p } = await draw(changed((v) => (v.plan.markers = [{ label: text, at: '2027-01-25' }])), 328)
  const [{ label }] = p.markers
  assert.equal(width, 328)
  assert.equal(label.anchor, 'start')
  assert.ok(label.x >= 12 && label.x + text.length * 6 <= 328, String(label.x))
})

test('a drawing gets wider for a section name that can’t break, and scrolls', async () => {
  const label = 'Everything the warehouse needs before the first order'
  const { width, groups, plan: p } = await draw(changed((v) => (v.groups[0].label = label)), 328)
  const [group] = groups
  assert.ok(width > 328)
  assert.ok(group.headingX + group.headingWidth <= right(group))
  assert.equal(p.right, width - 20)
})

test('long dates in a narrow drawing go under the name instead of squeezing it', async () => {
  const at = ['2027-09-28T09:00:00.123', '2027-09-28T17:30:00.456']
  const [row] = (await draw(timed(at), 640)).plan.rows
  assert.deepEqual(row.name.lines, ['Retry failed charges'])
  assert.ok(row.when.y > row.name.y)
})

test('dates in a narrow drawing break before “to” only when that saves the name a line', async () => {
  const view = changed((v) => {
    Object.assign(v.plan.tasks[5], { from: '2027-05-24', to: '2027-06-19' })
    Object.assign(v.plan.tasks[1], { from: '2027-03-15', to: '2027-05-01' })
    v.nodes[5].label = 'Gifts'
  })
  const { rows } = (await draw(view, 640)).plan
  assert.deepEqual(rows[5].when.lines, ['24 May to 18 June'])
  assert.deepEqual(rows[1].when.lines, ['15 Mar', 'to 30 Apr'])
})

test('a subtitle under one line of name starts below the second line of dates it would touch', async () => {
  const view = changed((v) => {
    v.nodes[0].subtitle = 'Checkout and delivery, with the couriers'
    v.nodes[1].subtitle = 'Payments'
    for (const i of [0, 1]) Object.assign(v.plan.tasks[i], { from: '2027-12-20', to: '2028-01-06' })
    v.nodes[1].label = 'Move'
  })
  const [long, short] = (await draw(view, 1088)).plan.rows
  assert.equal(long.when.lines.length, 2)
  assert.equal(long.subtitle.y, long.when.y + 36)
  assert.equal(short.subtitle.y, short.name.y + 18)
})

test('a subtitle wider than a phone has its lines in the box and room above the dates', async () => {
  const text = 'WWWWWWWWWWWWWWWWWWW WWWWWWWWWWWWWWWWWWW'
  const { boxes: [box], plan: { rows: [row] } } = await draw(changed((v) => (v.nodes[0].subtitle = text)), 328)
  assert.deepEqual(box.subtitle, ['WWWWWWWWWWWWWWWWWWW', 'WWWWWWWWWWWWWWWWWWW'])
  assert.equal(row.when.y, row.subtitle.y + 36)
})

test('what a task changes says nothing twice and leaves the arrow to the drawing', async () => {
  const parts = ['Payments', 'Card provider'].map((name) => ({ id: name, name }))
  const view = changed((v) => (v.plan.tasks[1].changes = { view: 'shop', parts, paths: [] }))
  for (const width of [1088, 328])
    assert.deepEqual((await draw(view, width)).plan.rows[1].changes.lines, ['Changes Payments and Card provider'])
})

test('hours along the top say the day once, and midnight says the next one', async () => {
  const view = timed(['2027-01-04T09:00:00.000', '2027-01-04T12:30:00.000'],
    ['2027-01-04T12:30:00.000', '2027-01-05T17:00:00.000'])
  const p = (await draw(view, 1088)).plan
  assert.deepEqual([p.first, p.last], ['2027-01-04T09:00:00.000', '2027-01-05T17:00:00.000'])
  assert.deepEqual(p.dates.map((d) => d.label), ['4 Jan 2027, 12:00', '18:00', '5 Jan', '06:00', '12:00'])
})

test('a plan with times of up to nine days has a date along the top, whichever day it starts', async () => {
  for (let day = 11; day < 18; day++)
    for (let days = 0; days < 9; days++) {
      const at = `2027-01-${day}T09:00:00.000`
      const p = (await draw(timed([at, `2027-01-${day + days}T17:00:00.000`]), 328)).plan
      assert.ok(p.dates.length, `${days} days from ${day} January`)
      assert.match(p.dates[0].label, /2027/)
    }
})

test('a lone key date with a time stands at its moment in a whole hour', async () => {
  const view = timed(['2027-01-04T09:00:00.000', '2027-01-04T09:00:00.000'])
  view.plan.tasks[0].milestone = true
  const { first, last, rows: [{ bar }] } = (await draw(view, 328)).plan
  assert.deepEqual([first, last], ['2027-01-04T09:00:00.000', '2027-01-04T10:00:00.000'])
  assert.equal(bar.x, 12)
})

test('dates over several years say each year where it starts', async () => {
  const view = changed((v) => (v.plan.tasks[9] = { id: 'open', from: '2028-12-11', to: '2028-12-11', milestone: true }))
  const labels = (await draw(view, 1088)).plan.dates.map((d) => d.label)
  assert.deepEqual(labels, ['Jan 2027', 'Apr', 'July', 'Oct', 'Jan 2028', 'Apr', 'July', 'Oct'])
})

test('a marker outside the tasks makes the chart longer, so its line is in it', async () => {
  const view = changed((v) => (v.plan.markers = [{ label: 'Sale', at: '2027-02-17' }]))
  const p = (await draw(view, 1088)).plan
  assert.equal(p.last, '2027-02-22')
  assert.ok(p.markers[0].x > p.left && p.markers[0].x < p.right)
})

test('an open section holds its tasks and a closed one its line and bar, each with its outline', async () => {
  const { groups, height, plan: p } = await draw(longPlan.view, 328)
  assert.equal(p.sections[0].top, groups[0].y)
  for (const [i, { bottom: end, closed }] of p.sections.entries()) {
    assert.equal(end - bottom(groups[i]), 16)
    assert.equal(closed.height, 60)
  }
  assert.ok(p.sections.at(-1).bottom < p.datesBelowY && p.datesBelowY < height)
})

test('a section name that makes a phone’s drawing wider than 640 px still has sections that open', async () => {
  const source = `gantt\nsection ${'W'.repeat(50)}\nPack :2027-01-01, 1d\n` + 'Send :1d\n'.repeat(12)
  const { compact } = value(await compile(source)).layouts
  assert.ok(compact.width > 640)
  assert.equal(compact.plan.sections.length, 1)
})

test('a task that waits for all 59 others, with the longest names, is drawn in the narrowest column', async () => {
  const tasks = Array.from({ length: 59 }, (_, i) => `${'W'.repeat(78)}${i + 10} :t${i}, 2027-01-04, 1d\n`)
  const waits = 'Open :after ' + tasks.map((_, i) => 't' + i).join(' ') + ', 1d'
  const view = value(toView(value(parse('gantt\n' + tasks.join('') + waits))))
  const { wide } = value(await prepare(view, 288)).layouts
  assert.ok(wide.plan.rows[59].when.lines.length > 256)
})

for (const [what, change] of [
  ['a plan without tasks for its parts', (v) => v.plan.tasks.pop()],
  ['tasks in another order than the parts', (v) => v.plan.tasks.reverse()],
  ['a date that doesn’t exist', (v) => (v.plan.tasks[0].to = '2027-02-30')],
  ['a task that ends before it starts', (v) => (v.plan.tasks[0].to = '2027-01-03')],
  ['a time in a plan of whole days', (v) => (v.plan.tasks[0].to = '2027-01-09T00:00:00.000')],
  ['nine markers', (v) => (v.plan.markers = Array.from({ length: 9 }, () => ({ label: 'Sale', at: '2027-01-11' })))],
  ['a marker with 81 characters', (v) => (v.plan.markers = [{ label: 'm'.repeat(81), at: '2027-01-11' }])],
  ['a section inside a section', (v) => (v.groups[1].parent = 'section 1')],
  ['a flowchart with a plan', (v) => delete v.type],
  ['a Gantt chart without one', (v) => delete v.plan],
])
  test('layout refuses ' + what, async () => {
    const result = await layout(changed(change), 1088)
    assert.equal(result.ok, false)
    assert.deepEqual(result.diagnostics.map((d) => [d.code, d.cause]), [['E_LAYOUT', undefined]])
  })

test('layout refuses an unknown diagram type', async () => {
  const view = value(toView(value(parse('flowchart LR\na --> b'))))
  const result = await layout({ ...view, type: 'unknown' }, 1088)
  assert.equal(result.ok, false)
  assert.deepEqual(result.diagnostics.map(({ code, cause }) => [code, cause]), [['E_LAYOUT', undefined]])
})

for (const [what, from, to, marker] of [
  ['a week extending before year zero', '0000-01-01', '0000-01-03'],
  ['a week extending into year 10000', '9999-12-30', '9999-12-31'],
  ['a task lasting 123 years', '2000-01-01', '2123-01-01'],
  ['a marker more than a century from the start', '2000-02-29', '2000-03-01', '2100-03-01'],
])
  test('layout refuses ' + what, async () => {
    const view = timed([from, to])
    delete view.plan.times
    if (marker) view.plan.markers = [{ label: 'End', at: marker }]
    for (const width of [328, 1088]) {
      const result = await layout(view, width)
      assert.equal(result.ok, false)
      assert.deepEqual(result.diagnostics.map(({ code, cause }) => [code, cause]), [['E_LAYOUT', undefined]])
    }
  })
