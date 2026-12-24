/** The places an XY chart plots, what it tells Mermaid, and the numbers a reader can look up. */
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { compileDocument } from 'relay-diagrams/markdown'
import { parse } from 'relay-diagrams/source'
import { pictureWords } from '../dist/render/picture-text.js'
import { value } from './fixtures.mjs'
import { typeExamples } from './pictures-types-fixtures.mjs'

const orders = typeExamples.xychart
const read = (source) => value(parse(source))
const chart = (body) => read('xychart\n' + body).picture

test('Orders a day keeps every plotted place and blanks the heading and commands before drawing', () => {
  const { picture, title, warnings } = read(orders.source)
  assert.deepEqual(warnings, [])
  assert.equal(title, 'Orders a day')
  assert.deepEqual(picture.data, orders.view.picture.data)
  assert.equal(picture.source, orders.view.picture.source)
})

for (const header of ['xychart-beta', 'xychart horizontal', 'xychart HORIZONTAL'])
  test(header + ' keeps its direction and reads BAR as bars', () => {
    const { source, data } = read(header + '\nBAR [1, 2]').picture
    assert.equal(source.split('\n')[0], header)
    assert.deepEqual(data.series, [{ type: 'bar', name: '', points: [{ x: '1', y: 1 }, { x: '2', y: 2 }] }])
  })

test('the chart, axes, series and points each keep their own title', () => {
  const { title, picture, accessible } = read(`---
title: Report
---
xychart
  title "Sales"
  accTitle: Sales by month
  x-axis "Month" [Jan, Feb, Mar]
  y-axis "Orders"
  line "Goal" [42 "record", 32, 37 "recovery"]`)
  assert.equal(title, 'Sales')
  assert.equal(accessible.title, 'Sales by month')
  assert.deepEqual(picture.data, {
    kind: 'xychart', x: { title: 'Month', names: ['Jan', 'Feb', 'Mar'] }, y: { title: 'Orders' },
    series: [{
      type: 'line', name: 'Goal',
      points: [{ x: 'Jan', y: 42, label: 'record' }, { x: 'Feb', y: 32 }, { x: 'Mar', y: 37, label: 'recovery' }],
    }],
  })
  assert.doesNotMatch(picture.source, /Report|Sales|accTitle/)
})

test('front matter supplies the heading when the chart has none', () => {
  assert.equal(read('---\ntitle: Sales\n---\nxychart\nline [12, 18]').title, 'Sales')
})

function finding(source, diagnostics) {
  assert.equal(diagnostics.length, 1, JSON.stringify(diagnostics))
  const [{ code, range, message, repair }] = diagnostics
  assert.ok(message && repair)
  assert.equal(range.line, source.slice(0, range.start).split('\n').length)
  assert.equal(range.column, range.start - source.lastIndexOf('\n', range.start - 1))
  return [code, source.slice(range.start, range.end), message, repair]
}

function refusal(source) {
  const parsed = parse(source)
  assert.equal(parsed.ok, false, source)
  return finding(source, parsed.diagnostics)
}

for (const [values, count, last] of [
  ['1, 2', 2, { x: 'Mar' }],
  ['1, 2, 3, 4', 4, { x: 'Mar', y: 3 }],
])
  test(count + ' values for three names warns at the series and lists only the three places', () => {
    const source = `xychart\nx-axis [Jan, Feb, Mar]\n  line "Goal" [${values}]`
    const { picture, warnings } = read(source)
    assert.deepEqual(picture.data.series[0].points, [{ x: 'Jan', y: 1 }, { x: 'Feb', y: 2 }, last])
    assert.deepEqual(finding(source, warnings), [
      'W_IGNORED', `line "Goal" [${values}]`, `“Goal” has ${count} values for 3 names.`,
      'Give each name one value.',
    ])
  })

const numeric = 'x-axis 0 --> 10\nbar [8, 9, 7]\nline [2, 4]'

test('each series spans the entire numeric axis independently', () => {
  assert.deepEqual(chart(numeric).data, {
    kind: 'xychart', x: { title: '' }, y: { title: '' },
    series: [
      { type: 'bar', name: '', points: [{ x: '0', y: 8 }, { x: '5', y: 9 }, { x: '10', y: 7 }] },
      { type: 'line', name: '', points: [{ x: '0', y: 2 }, { x: '10', y: 4 }] },
    ],
  })
})

test('a late x axis warns at the axis in Markdown and still places the points above it', () => {
  const body = 'xychart\nline "Goal" [2, 4]\n  x-axis [Jan, Feb]'
  const markdown = 'Orders\n\n```mermaid\n' + body + '\n```\n'
  const { blocks, roots, diagnostics } = value(compileDocument(markdown, { mode: 'plain' }))
  assert.deepEqual(blocks.map(block => block.disposition), ['selected'])
  assert.deepEqual(finding(markdown, diagnostics), [
    'W_IGNORED', 'x-axis [Jan, Feb]', 'Mermaid places “Goal” before it reads this axis.',
    'Put the axes above the bars and lines.',
  ])
  assert.deepEqual(roots[0].views[0].picture.data.series[0].points, [{ x: 'Jan', y: 2 }, { x: 'Feb', y: 4 }])
})

test('a late y axis needs no warning', () => {
  assert.deepEqual(read('xychart\nline "Goal" [2, 4]\ny-axis 0 --> 10').warnings, [])
})

for (const [body, added] of [
  ['bar [180, 430]', 'y-axis -0.0005 --> 500'],
  ['bar [0, 0]', 'y-axis -0.000001 --> 1'],
  ['bar [-5, -1]', 'y-axis -5 --> 0'],
  ['bar [-1, 5]', 'y-axis -1 --> 5'],
  ['bar [0, 0.0000001]', 'y-axis -0.0000000000001 --> 0.0000001'],
  ['bar [0.1, 0.3]', 'y-axis -0.0000003 --> 0.3'],
  ['bar [1, 2]\nline [4, 9]', 'y-axis -0.00001 --> 10'],
  ['y-axis "Paid orders" 0 --> 3\nbar [1, 2]', 'y-axis "Paid orders" -0.000003 --> 3'],
  ['y-axis 100 --> 500\nbar [180, 430]'],
  ['line [180, 430]'],
  ['y-axis 0 --> 3\nline [1, 2]'],
])
  test(body.replace('\n', ' and ') + (added ? ' adds ' + added : ' keeps its own scale'), () => {
    assert.equal(chart(body).source, 'xychart\n' + body + (added ? '\n' + added : ''))
  })

for (const [source, expected] of [
  ['Xychart\nbar [1]', ['E_SYNTAX', 'Xychart', 'Expected xychart.', 'Write xychart in small letters.']],
  ['xychart', ['E_SYNTAX', 'xychart', 'This chart has nothing to draw.', 'Add a line such as bar [12, 18, 9].']],
])
  test(expected[2], () => assert.deepEqual(refusal(source), expected))

for (const [body, token] of [['bar [1e3]', 'e'], ['bar []', ']'], ['x-axis 0 -->', 'xychart']])
  test(body + ' points to the mistake or the header for an empty range', () => {
    assert.deepEqual(refusal('xychart\n' + body).slice(0, 2), ['E_SYNTAX', token])
  })

const names = Array.from({ length: 60 }, (_, i) => 'Day' + (i + 1)).join(', ')
const sixty = Array(60).fill(1).join(', ')
const eight = Array.from({ length: 8 }, (_, i) => `bar "Week ${i + 1}" [${sixty}]`).join('\n')

test('eight series can each fill sixty named places', () => {
  const { picture, warnings } = read(`xychart\nx-axis [${names}]\n${eight}`)
  assert.deepEqual(warnings, [])
  assert.equal(picture.data.x.names.length, 60)
  assert.deepEqual(picture.data.series.map(({ points }) => points.length), [60, 60, 60, 60, 60, 60, 60, 60])
})

for (const [body, token, limit] of [
  [eight + '\nline "Target" [5]', 'line "Target" [5]', '8 bars and lines'],
  [`bar [${sixty}, 99]`, '99', '60 values in one series'],
  [`x-axis [${names}, Last]\nline [${sixty}]`, 'Last', '60 names on an axis'],
])
  test('the first item beyond ' + limit + ' is underlined', () => {
    assert.deepEqual(refusal('xychart\n' + body), [
      'E_LIMIT', token, 'A diagram can have up to ' + limit + '.', 'Split the diagram.',
    ])
  })

test('a palette follows the order of plots and leaves out a URL', () => {
  const { picture } = read(`---
config:
  themeVariables:
    xyChart:
      plotColorPalette: "#abc, url(x)"
---
xychart
line [2, 3]
bar [1, 2]`)
  assert.deepEqual(picture.own.map(({ name, use, color }) => [name, use, color]), [
    ['plotColorPalette0', 'line', '#abc'],
  ])
})

function rows({ label, html }) {
  assert.equal(label, 'See the numbers')
  return [...html.matchAll(/<tr>(.*?)<\/tr>/gs)].map(([, row]) =>
    [...row.matchAll(/<t[hd]\b[^>]*>(.*?)<\/t[hd]>/gs)].map(([, cell]) => cell))
}

test('the table and screen reader give both numbers month by month', () => {
  const words = pictureWords(orders.view)
  assert.deepEqual(rows(words), [
    ['Name', '2027', 'Goal'], ['Jan', '180', '200'], ['Feb', '210', '240'], ['Mar', '260', '280'],
    ['Apr', '250', '320'], ['May', '340', '360'], ['Jun', '430', '400'],
  ])
  assert.equal(words.spoken, 'Jan: 2027 180, Goal 200. Feb: 2027 210, Goal 240. Mar: 2027 260, Goal 280. ' +
    'Apr: 2027 250, Goal 320. May: 2027 340, Goal 360. Jun: 2027 430, Goal 400.')
})

test('a single unnamed line uses the axis title and keeps the point label and missing cell', () => {
  const view = read('xychart\nx-axis "Month" [Jan, Feb, Mar]\ny-axis "Orders"\nline [42 "record", 0]')
  assert.deepEqual(rows(pictureWords(view)), [
    ['Month', 'Orders'], ['Jan', '42 (record)'], ['Feb', '0'], ['Mar', '–'],
  ])
})

test('the table joins unnamed bars and lines by number, leaving a gap at five', () => {
  assert.deepEqual(rows(pictureWords(read('xychart\n' + numeric))), [
    ['Name', 'Bars 1', 'Line 1'], ['0', '8', '2'], ['5', '9', '–'], ['10', '7', '4'],
  ])
})
