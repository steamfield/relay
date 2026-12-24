/** The same plan measured for a page and a phone, before anything is drawn. */
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { layout } from '@steamfield/relay/layout'
import advances from '../dist/layout/advances.json' with { type: 'json' }
import { value } from './fixtures.mjs'
import { longPlan, plan } from './gantt-fixtures.mjs'

const draw = async (view, width) => value(await layout(view, width))
const chart = async (view, width) => (await draw(view, width)).plan
const words = ({ lines }) => lines.join(' ')
const right = ({ x, w }) => x + w
const bottom = ({ y, h }) => y + h
const day = { from: '2027-01-06', to: '2027-01-07' }

function viewOf(tasks, options = {}) {
  const nodes = tasks.map((_, i) => ({
    ...plan.view.nodes[0], id: 't' + i, label: 'Task ' + i, group: null,
  }))
  return {
    ...plan.view, nodes, edges: [], groups: [],
    plan: { tasks: tasks.map((task, i) => ({ ...task, id: nodes[i].id })), ...options },
  }
}

function after(from, to) {
  return { ...plan.view.edges[0], id: from + '>' + to, from, to }
}

// Examples/plan.md ends with Cut over. The larger fixture continues into February.
const example = {
  ...plan.view,
  nodes: [...plan.view.nodes.slice(0, 2), { ...plan.view.nodes[2], id: 'cut', label: 'Cut over' }],
  edges: [after('retries', 'provider'), after('provider', 'cut')],
  groups: [{ ...plan.view.groups[0], nodes: ['retries', 'provider', 'cut'] }],
  plan: {
    tasks: [...plan.view.plan.tasks.slice(0, 2), { ...plan.view.plan.tasks[2], id: 'cut' }],
    off: plan.view.plan.off.slice(0, 5),
  },
}

for (const [width, left, end, labels, ticks, bars, middle] of [
  [1088, 384, 1063, ['4 Jan 2027', '11 Jan', '18 Jan', '25 Jan'], [384, 554, 724, 893], [[385, 119], [555, 289]], 905],
  [328, 12, 308, ['4 Jan 2027', '18 Jan'], [12, 160], [[13, 51], [87, 125]], 239],
]) {
  test(`the checkout example covers 4 through 31 January at ${width} px`, async () => {
    const p = await chart(example, width)
    assert.deepEqual([p.first, p.last, p.left, p.right], ['2027-01-04', '2027-02-01', left, end])
    assert.deepEqual(p.dates.map(d => d.label), labels)
    assert.deepEqual(p.dates.map(d => d.x), ticks)
    clearDates(p, width)
    for (const { strip } of p.rows) assert.deepEqual([strip.x, right(strip)], [left, end])
    assert.deepEqual(p.rows.slice(0, 2).map(({ bar }) => [bar.x, bar.w]), bars)
    const diamond = p.rows[2].bar
    assert.deepEqual([diamond.x + 9, diamond.w, diamond.h], [middle, 18, 18])
  })
}

test('the page gives short dates and the phone says the status or what the task waits for', async () => {
  const wide = await chart(example, 1088)
  assert.deepEqual(wide.rows.map(r => words(r.when)), ['4 to 8 Jan', '11 to 22 Jan', '25 Jan'])
  const phone = await chart(example, 328)
  assert.deepEqual(phone.rows.map(r => words(r.when)), [
    '4 to 8 January, done', '11 to 22 January, under way', '25 January, after Move to the new card provider',
  ])
  const { rows } = await chart(longPlan.view, 328)
  assert.equal(words(rows.find(r => r.id === 'old').when),
    '28 June, after Gift cards and Sales tax for 12 countries')
  assert.equal(words(rows.find(r => r.id === 'help').when), '2 to 27 August')
})

// Only overlap checks use layout's glyph table. The mocks use 15 px bold names and 13 px regular dates.
// Measure to the nearest pixel, so the provider name and its dates leave 12 px at 1088.
function ink(text, size = 13, weight = 400) {
  const units = [...text].reduce((sum, c) => sum + advances[weight][c.codePointAt(0)], 0)
  return Math.round(units * size / 1000)
}

function clearDates({ dates }, width) {
  assert.ok(dates.length)
  for (const [i, { x, label }] of dates.entries()) {
    assert.ok(x >= 0 && x + ink(label) <= (dates[i + 1]?.x ?? width), label)
    if (i) assert.ok(x - dates[i - 1].x >= 64, label)
  }
}

function readable(row, box, label, phone) {
  const { name, when, strip } = row
  assert.equal(name.lines.join(label.includes(' ') ? ' ' : ''), label)
  assert.ok(box.x <= name.x && box.y < name.y && right(box) >= right(strip) && bottom(box) >= bottom(strip))
  const nameEnd = name.x + Math.max(...name.lines.map(line => ink(line, 15, 600)))
  const dateWidth = Math.max(...when.lines.map(line => ink(line)))
  const lastName = name.y + 18 * (name.lines.length - 1)
  const lastDate = when.y + 18 * (when.lines.length - 1)
  if (phone) {
    assert.equal(when.anchor, 'start')
    assert.ok(nameEnd <= right(box) && when.x + dateWidth <= right(box), label)
    assert.ok(lastName + 15 <= when.y && lastDate < strip.y, label)
    assert.ok(box.h >= 44)
    assert.equal(strip.h, 28)
  } else {
    assert.deepEqual([when.anchor, when.x], ['end', strip.x - 14])
    assert.ok(nameEnd + 12 <= when.x - dateWidth, label)
    if (name.x + ink(label, 15, 600) + 12 <= when.x - dateWidth) assert.equal(name.lines.length, 1, label)
    assert.ok(Math.max(lastName, lastDate) <= bottom(box) && box.h >= 30, label)
  }
}

function inside(inner, outer) {
  assert.ok(inner.x >= outer.x && inner.y >= outer.y)
  assert.ok(right(inner) <= right(outer) && bottom(inner) <= bottom(outer))
}

function wholeNumbers(item, path = 'geometry') {
  if (typeof item === 'number') assert.ok(Number.isInteger(item), path + ' = ' + item)
  if (item && typeof item === 'object')
    for (const [key, child] of Object.entries(item)) wholeNumbers(child, path + '.' + key)
}

for (const width of [1088, 328]) {
  test(`every task has a whole, readable row in its section at ${width} px`, async () => {
    const { view } = longPlan
    const geometry = await draw(view, width)
    const { plan: p, boxes, groups, height } = geometry
    wholeNumbers(geometry)
    clearDates(p, width)
    assert.equal(geometry.width, width)
    assert.deepEqual(groups.map(g => g.id), view.groups.map(g => g.id))
    assert.deepEqual(p.rows.map(r => r.id), view.nodes.map(n => n.id))
    assert.equal(boxes.length, p.rows.length)
    for (const [i, row] of p.rows.entries()) {
      const node = view.nodes[i]
      const box = boxes.find(b => b.id === node.id)
      const group = groups.find(g => g.id === node.group)
      inside(group, { x: 0, y: 0, w: width, h: height })
      inside(box, group)
      assert.ok(group.headingY < box.y)
      readable(row, box, node.label, width === 328)
      if (i) {
        const previous = p.rows[i - 1].strip
        const gap = (width === 328 ? box.y : row.strip.y) - bottom(previous)
        assert.ok(gap >= (width === 328 ? 18 : 8), node.label)
      }
    }
  })

  test(`bars and diamonds stay over their dates on the nine-month strip at ${width} px`, async () => {
    const { left, right: end, rows } = await chart(longPlan.view, width)
    // 273 calendar days, from 1 January through 30 September.
    const scale = (end - left) / 273
    const x = date => left + (Date.parse(date) - Date.UTC(2027, 0, 1)) / 864e5 * scale
    for (const [i, task] of longPlan.view.plan.tasks.entries()) {
      const { bar, strip, check } = rows[i]
      assert.deepEqual([strip.x, right(strip)], [left, end])
      inside(bar, strip)
      assert.equal(bar.h, 18)
      assert.ok(Math.abs(bar.y + 9 - strip.y - strip.h / 2) <= 0.5)
      assert.equal(!!check, task.status === 'done')
      if (task.milestone) {
        assert.equal(bar.w, 18)
        assert.ok(Math.abs(bar.x + 9 - x(task.from) - scale / 2) <= 1)
      } else {
        assert.ok(bar.w >= 8)
        assert.ok(Math.abs(bar.x - x(task.from) - 1) <= 1, task.id)
        assert.ok(Math.abs(bar.w - Math.max(8, x(task.to) - x(task.from) - 2)) <= 1, task.id)
      }
    }
  })

  test(`an unbroken 80-character name wraps without losing letters at ${width} px`, async () => {
    const view = viewOf([day, day])
    view.nodes[0].label = 'W'.repeat(80)
    const { boxes, plan: { rows } } = await draw(view, width)
    readable(rows[0], boxes[0], 'W'.repeat(80), width === 328)
    assert.ok(bottom(boxes[0]) <= boxes[1].y)
  })
}

test('the same name fits beside its own short dates and wraps beside longer dates', async () => {
  const view = viewOf([day, { from: '2027-01-28', to: '2027-02-04' }])
  for (const node of view.nodes) node.label = 'Move to the new card provider'
  const { rows } = await chart(view, 1088)
  assert.deepEqual(rows[0].name.lines, ['Move to the new card provider'])
  assert.ok(rows[1].name.lines.length > 1)
  assert.deepEqual((await chart(example, 1088)).rows[1].name.lines, ['Move to the new card provider'])
})

test('dates longer than 140 px break before “to” and keep both years', async () => {
  const view = viewOf([{ from: '2027-12-20', to: '2028-01-06' }])
  assert.deepEqual((await chart(view, 1088)).rows[0].when.lines, ['20 Dec 2027', 'to 5 Jan 2028'])
})

test('at 640 px the dates move from under the name to its right', async () => {
  const view = viewOf([day])
  const phone = await chart(view, 639)
  const wide = await chart(view, 640)
  assert.ok(phone.rows[0].when.y > phone.rows[0].name.y)
  assert.equal(wide.rows[0].when.y, wide.rows[0].name.y)
  assert.ok(Math.abs(wide.left - 640 * 0.36) <= 1)
  assert.equal(wide.right, 615)
})

test('a ten-week plan keeps the same whole months when the page labels weeks', async () => {
  const view = viewOf([{ from: '2027-01-04', to: '2027-03-15' }])
  for (const width of [1088, 328]) {
    const p = await chart(view, width)
    assert.deepEqual([p.first, p.last], ['2027-01-01', '2027-04-01'])
    clearDates(p, width)
    const labels = p.dates.map(d => d.label)
    if (width === 328) assert.deepEqual(labels, ['Jan 2027', 'Feb', 'Mar'])
    else assert.deepEqual(labels.slice(0, 3), ['4 Jan 2027', '18 Jan', '1 Feb'])
  }
})

test('the first date keeps its year, and the dates are two weeks apart when the next would overlap it', async () => {
  const view = viewOf([{ from: '2027-09-13', to: '2027-10-11' }])
  const p = await chart(view, 328)
  clearDates(p, 328)
  assert.deepEqual(p.dates.map(d => d.label), ['13 Sept 2027', '27 Sept'])
})

test('a single day without a section uses the week the author chose', async () => {
  for (const [week, first, last] of [[1, '2027-01-04', '2027-01-11'], [0, '2027-01-03', '2027-01-10']]) {
    const { groups, plan: p } = await draw(viewOf([day], { week }), 328)
    assert.deepEqual([groups, p.first, p.last], [[], first, last])
    assert.equal(words(p.rows[0].when), '6 January')
    assert.ok(Math.abs(p.rows[0].bar.w - (296 / 7 - 2)) <= 1)
  }
})

test('a lone milestone is in the middle of its day, even with no other endpoints', async () => {
  const view = viewOf([{ from: '2027-01-07', to: '2027-01-07', milestone: true }])
  const { first, last, rows: [{ bar }] } = await chart(view, 328)
  assert.deepEqual([first, last], ['2027-01-04', '2027-01-11'])
  assert.deepEqual([bar.x + 9, bar.w, bar.h], [160, 18, 18])
})

test('one day and a milestone at the end of a year stay visible and tappable', async () => {
  const view = viewOf([
    { from: '2027-01-01', to: '2028-01-01' },
    { from: '2027-12-31', to: '2028-01-01', status: 'done' },
    { from: '2027-12-31', to: '2027-12-31', milestone: true },
  ])
  const { boxes, plan: { rows } } = await draw(view, 328)
  for (const { bar, strip } of rows.slice(1)) {
    inside(bar, strip)
    assert.ok(right(bar) >= right(strip) - 1)
  }
  assert.equal(rows[1].bar.w, 8)
  assert.equal(rows[1].check.x + 12 + 5, rows[1].bar.x)
  assert.equal(rows[2].bar.w, 18)
  assert.ok(boxes.every(box => box.h >= 44))
})

test('a check moves from beside a 21 px bar to the middle of a 22 px bar', async () => {
  const view = viewOf([{ from: '2027-01-04', to: '2027-02-01' }, { ...day, status: 'done' }])
  for (const [width, size] of [[1045, 21], [1088, 22]]) {
    const { bar, check } = (await chart(view, width)).rows[1]
    assert.equal(bar.w, size)
    assert.equal(check.x, size === 21 ? right(bar) + 5 : bar.x + 5)
    assert.equal(check.y, bar.y + 3)
  }
})

test('weekends appear at 4 px a day and disappear at 3.9 px a day', async () => {
  const view = viewOf([{ from: '2027-01-01', to: '2027-05-01' }], {
    off: [{ from: '2027-01-02', to: '2027-01-04' }],
  })
  for (const [width, scale] of [[789, 4], [770, 3.9]]) {
    const p = await chart(view, width)
    assert.deepEqual([p.first, p.last], ['2027-01-01', '2027-05-01'])
    assert.equal((p.right - p.left) / 120, scale)
    assert.deepEqual(p.off, scale === 4 ? [{ x: 288, w: 8 }] : [])
  }
})

test('days off stop at both edges of the chart, including the weekend after the last task', async () => {
  const view = viewOf([day], { off: [
    { from: '2027-01-02', to: '2027-01-05' },
    { from: '2027-01-09', to: '2027-01-12' },
    { from: '2027-01-16', to: '2027-01-18' },
  ] })
  const { off, left, right: end } = await chart(view, 328)
  assert.equal(off.length, 2)
  assert.deepEqual([off[0].x, right(off[1])], [left, end])
  assert.ok(Math.abs(off[0].w - 296 / 7) <= 1 && Math.abs(off[1].w - 592 / 7) <= 1)
})

test('a forty-minute plan shows a whole hour, with no invented day or place for today', async () => {
  const view = viewOf([{ from: '2000-01-01T09:10:00.000', to: '2000-01-01T09:50:00.000' }],
    { times: true, without: 'date' })
  for (const width of [328, 1088]) {
    const p = await chart(view, width)
    assert.deepEqual([p.first, p.last], ['2000-01-01T09:00:00.000', '2000-01-01T10:00:00.000'])
    assert.deepEqual(p.dates.map(d => d.label), ['09:00', '09:15', '09:30', '09:45'])
    assert.equal(p.todayY, undefined)
    const { bar, when } = p.rows[0]
    assert.equal(words(when), '09:10 to 09:50')
    assert.ok(Math.abs(bar.x - p.left - (p.right - p.left) / 6 - 1) <= 1)
    assert.ok(Math.abs(bar.w - (p.right - p.left) * 2 / 3 + 2) <= 1)
  }
})

test('a century still has distinct years along the top and the same limits at both widths', async () => {
  const view = viewOf([{ from: '1900-01-01', to: '2000-01-01' }])
  for (const width of [1088, 328]) {
    const p = await chart(view, width)
    assert.deepEqual([p.first, p.last], ['1900-01-01', '2000-01-01'])
    clearDates(p, width)
    assert.match(p.dates[0].label, /1900/)
    assert.match(p.dates[1].label, width === 328 ? /1950/ : /1910/)
  }
})

test('nearby markers stack, the last faces left and today has its own row', async () => {
  const markers = [
    { label: 'Start of sale', at: '2027-01-05' },
    { label: 'First orders', at: '2027-01-06' },
    { label: 'Sale ends', at: '2027-01-31' },
  ]
  const p = await chart(viewOf([{ from: '2027-01-04', to: '2027-02-01' }], { markers }), 328)
  assert.deepEqual(p.markers.map(m => m.label.text), ['Start of sale', 'First orders', 'Sale ends'])
  const [a, b, c] = p.markers
  assert.ok(c.x >= p.right - 296 / 28 && c.x <= p.right)
  assert.equal(a.label.y, p.datesY + 20)
  assert.ok(Math.abs(b.label.y - a.label.y) >= 13)
  for (const { x, label } of p.markers) {
    const end = label.text === 'Sale ends'
    assert.deepEqual([label.anchor, label.x], end ? ['end', x - 5] : ['start', x + 5])
    const left = end ? label.x - ink(label.text, 13, 600) : label.x
    assert.ok(left >= p.left && left + ink(label.text, 13, 600) <= p.right)
    assert.ok(p.todayY >= label.y + 13)
  }
  assert.ok(p.todayY + 13 <= p.rows[0].name.y)
})

test('eight markers on one day keep all eight names clear of one another', async () => {
  const markers = Array.from({ length: 8 }, (_, i) => ({ label: 'Offer ' + i, at: day.from }))
  const p = await chart(viewOf([day], { markers }), 328)
  assert.deepEqual(p.markers.map(m => m.label.text).sort(), markers.map(m => m.label))
  const baselines = p.markers.map(m => m.label.y).sort((a, b) => a - b)
  for (const [i, y] of baselines.entries()) assert.ok(y - (baselines[i - 1] ?? p.datesY) >= 13)
  assert.ok(p.todayY >= baselines.at(-1) + 13 && p.rows[0].name.y >= p.todayY + 13)
})

test('today has space even without markers, unless turned off or the year is missing', async () => {
  const p = await chart(viewOf([day]), 1088)
  assert.ok(p.todayY >= p.datesY + 13 && p.todayY < p.rows[0].name.y)
  assert.equal((await chart(viewOf([day], { today: false }), 1088)).todayY, undefined)
  const yearless = viewOf([{ from: '2000-01-04', to: '2000-01-05' }], { without: 'year' })
  const { todayY, dates, rows } = await chart(yearless, 328)
  assert.equal(todayY, undefined)
  assert.ok(dates.length)
  for (const { label } of dates) assert.doesNotMatch(label, /\d{4}/)
  assert.equal(words(rows[0].when), '4 January')
})

function grouped(count, sections) {
  const view = viewOf(Array.from({ length: count }, () => day))
  view.groups = Array.from({ length: sections }, (_, i) => ({
    id: 'section ' + (i + 1), label: 'Part ' + (i + 1), nodes: [], inside: null,
  }))
  for (const [i, node] of view.nodes.entries()) {
    const group = view.groups[Math.floor(i * sections / count)]
    node.group = group.id
    group.nodes.push(node.id)
  }
  return view
}

test('past twelve tasks the dates repeat below and only the phone has sections that open', async () => {
  for (const width of [328, 1088]) {
    const short = await chart(grouped(12, 2), width)
    assert.equal(short.sections, undefined)
    assert.equal(short.datesBelowY, undefined)
    const long = await chart(grouped(13, 2), width)
    assert.ok(long.datesBelowY > bottom(long.rows.at(-1).strip))
    if (width === 328) assert.deepEqual(long.sections.map(s => s.open), [false, false])
    else assert.equal(long.sections, undefined)
  }
})

test('a phone keeps ungrouped work visible and opens only sections with active tasks', async () => {
  const view = grouped(13, 3)
  view.nodes[0].group = null
  view.groups[0].nodes.shift()
  view.plan.tasks[1].status = 'done'
  view.plan.tasks[5].status = 'active'
  view.plan.tasks[12].critical = true
  const { sections, rows } = await chart(view, 328)
  assert.deepEqual(sections.map(s => [s.group, s.open]), [
    [null, true], ['section 1', false], ['section 2', true], ['section 3', false],
  ])
  for (const [i, section] of sections.entries()) {
    if (i) assert.equal(section.top, sections[i - 1].bottom)
    for (const [j, node] of view.nodes.entries()) {
      if (node.group !== section.group) continue
      assert.ok(rows[j].name.y > section.top && bottom(rows[j].strip) <= section.bottom)
    }
  }
})

test('each closed section sums up its own tasks, with one bar for their whole span', async () => {
  const { sections, left, right: end } = await chart(longPlan.view, 328)
  assert.deepEqual(sections.map(({ closed }) => [words(closed.when), closed.status, !!closed.check]), [
    ['5 tasks, all done, 4 January to 22 February', 'done', true],
    ['6 tasks, 1 March to 28 June', 'active', false],
    ['6 tasks, 1 March to 16 July', 'active', false],
    ['4 tasks, 3 May to 30 July', undefined, false],
    ['5 tasks, 19 July to 21 September', undefined, false],
  ])
  const spans = [[3, 53], [59, 179], [59, 197], [122, 211], [199, 264]]
  for (const [i, { top, closed }] of sections.entries()) {
    const { bar, strip, when } = closed
    const [start, finish] = spans[i]
    assert.ok(when.y > top && when.y + 18 * (when.lines.length - 1) < strip.y)
    assert.ok(bottom(strip) <= top + 38 + closed.height)
    assert.deepEqual([strip.x, right(strip)], [left, end])
    inside(bar, strip)
    assert.ok(Math.abs(bar.x - left - start * 296 / 273 - 1) <= 1)
    assert.ok(Math.abs(right(bar) - left - finish * 296 / 273 + 1) <= 1)
  }
})

test('a subtitle and a line about the changed part fit under the task name', async () => {
  const view = viewOf([day])
  view.nodes[0].subtitle = 'Payments team'
  view.plan.tasks[0].changes = {
    view: 'shop', parts: [{ id: 'bank', name: 'Card provider' }],
    paths: [{ path: 'shop.bank', name: 'Card provider' }],
  }
  for (const width of [1088, 328]) {
    const { boxes, plan: { rows: [row] } } = await draw(view, width)
    assert.equal(row.subtitle.text, 'Payments team')
    assert.ok(row.subtitle.y >= row.name.y + 15)
    assert.match(words(row.changes), /^Changes Card provider/)
    assert.ok(row.changes.y >= row.subtitle.y + 13 && row.changes.y < bottom(boxes[0]))
    if (width === 328) assert.ok(row.when.y >= row.subtitle.y + 13 &&
      row.changes.y >= row.when.y + 13 && row.changes.y < row.strip.y)
  }
})

test('the opener for a diagram inside a task has the whole row and room for its own line', async () => {
  const view = viewOf([day, day])
  view.nodes[0].inside = { type: 'flowchart', count: 2 }
  for (const width of [1088, 328]) {
    const { boxes, plan: { rows: [row] } } = await draw(view, width)
    const [box, next] = boxes
    assert.equal(box.id, row.id)
    inside(row.strip, box)
    assert.ok(box.x <= row.name.x && box.y < row.name.y && bottom(box) <= next.y)
    // The renderer supplies “2 inside”. The box must have space for that line as well as the task.
    const below = bottom(box) - Math.max(row.name.y, row.when.y)
    assert.ok(below >= 13 + (width === 328 ? row.strip.h : 0))
  }
})

function busy(count = 60, groups = 12, links = 100) {
  const view = grouped(count, groups)
  for (const [i, task] of view.plan.tasks.entries()) {
    if (i >= 10) Object.assign(task, { from: '2027-01-07', to: '2027-10-01' })
  }
  view.edges = Array.from({ length: links }, (_, i) => after('t' + i % 10, 't' + (10 + Math.floor(i / 10))))
  return view
}

test('sixty tasks in twelve sections fit over nine months without drawing the hundred links', async () => {
  const view = busy()
  for (const width of [1088, 328]) {
    const { plan: p, groups, solves, routes } = await draw(view, width)
    assert.deepEqual([p.rows.length, groups.length, solves, routes], [60, 12, 0, []])
    assert.deepEqual([p.first, p.last], ['2027-01-01', '2027-10-01'])
  }
})

for (const [what, make, limit] of [
  ['tasks', n => busy(n), 60],
  ['sections', n => grouped(13, n), 12],
  ['dependencies', n => busy(21, 1, n), 100],
]) {
  test(`layout accepts ${limit} ${what} and refuses one more`, async () => {
    await draw(make(limit), 1088)
    await refused(make(limit + 1))
  })
}

async function refused(view) {
  const result = await layout(view, 1088)
  assert.equal(result.ok, false)
  assert.deepEqual(result.diagnostics.map(d => d.code), ['E_LAYOUT'])
}

for (const [what, field, limit] of [
  ['task name', v => v.nodes[0], 80],
  ['section name', v => v.groups[0], 80],
  ['subtitle', v => v.nodes[0], 40],
]) {
  test(`layout accepts ${limit} characters in a ${what} and refuses one more`, async () => {
    const view = grouped(1, 1)
    const key = what === 'subtitle' ? 'subtitle' : 'label'
    field(view)[key] = 'i'.repeat(limit)
    await draw(structuredClone(view), 1088)
    field(view)[key] += 'i'
    await refused(view)
  })
}
