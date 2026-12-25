/** Reading an XY chart: its words, where values are plotted, the range bars need, its mistakes and its table. */
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { compileDocument } from '@steamfield/relay/markdown'
import { parse, toView } from '@steamfield/relay/source'
import { validateDocument } from '@steamfield/relay/validate'
import { pictureWords } from '../dist/render/picture-text.js'
import { value } from './fixtures.mjs'
import { typeExamples } from './pictures-types-fixtures.mjs'
import { refused } from './source-findings.mjs'

const relay = '%%@relay 1\n'
const read = (source) => value(parse(source))
const dataOf = (source) => read(source).picture.data
const warned = (source) => read(source).warnings.map(({ code, message, repair, range }) =>
  [code, message, repair, source.slice(range.start, range.end)])
const list = (count, item) => Array.from({ length: count }, (_, i) => item(i)).join(', ')
const words = (source) => pictureWords({ picture: read(source).picture })
/** The cells of a table, by row, headings first. */
const cells = (source) => words(source).html.split('</tr>').slice(0, -1)
  .map((row) => [...row.matchAll(/<t[hd][^>]*>([^<]*)<\/t[hd]>/g)].map(([, cell]) => cell))

test('the example gives the complete view before layout', () => {
  const { source, view } = typeExamples.xychart
  assert.deepEqual(value(toView(read(source))), view)
})

test('a chart in Markdown is read by the compiler and by the check for editors', () => {
  const fence = (body) => '```mermaid\n' + body + '\n```\n'
  const good = fence(typeExamples.xychart.source)
  const [view] = value(compileDocument(good)).roots[0].views
  assert.deepEqual(view.picture.data, typeExamples.xychart.view.picture.data)
  assert.deepEqual(value(validateDocument(good)).diagnostics, [])
  const bad = value(compileDocument(fence('xychart\n' + relay)))
  assert.deepEqual(bad.diagnostics.map(({ code, message }) => [code, message]),
    [['E_SYNTAX', 'This chart has nothing to draw.']])
})

// Words.

test('the header can say beta and a direction in any capitals, and keywords any capitals too', () => {
  const { picture } = read('xychart-beta HORIZONTAL\nX-AXIS [a]\nY-AXIS 1 --> 2\nBAR "A" [1]')
  assert.equal(picture.source, 'xychart-beta HORIZONTAL\nX-AXIS [a]\nY-AXIS 1 --> 2\nBAR "A" [1]')
  assert.deepEqual(picture.data.series, [{ type: 'bar', name: 'A', points: [{ x: 'a', y: 1 }] }])
})

test('labels are plain words without quotes, marks or entities', () => {
  const source = 'xychart\nx-axis "`**Month** of _sale_`" ["Q1 &amp; Q2", b c]\ny-axis "a --> b"\n' +
    'line "`**Fast**`" [1 "`*peak*`", 2 " "]'
  assert.deepEqual(dataOf(source), {
    kind: 'xychart', x: { title: 'Month of sale', names: ['Q1 & Q2', 'b c'] }, y: { title: 'a --> b' },
    series: [{ type: 'line', name: 'Fast', points: [{ x: 'Q1 & Q2', y: 1, label: 'peak' }, { x: 'b c', y: 2 }] }],
  })
})

for (const [what, source, title] of [
  ['the last title, without its quotes', '---\ntitle: Front\n---\nxychart\ntitle One\ntitle "`**Two**`"\nbar [1]', 'Two'],
  ['the title in the front matter', '---\ntitle: Front\n---\nxychart\nbar [1]', 'Front'],
  ['the name of its type without a title', 'xychart\nbar [1]', 'Chart'],
])
  test('a chart is called by ' + what, () => {
    assert.equal(read(source).title, title)
    assert.doesNotMatch(read(source).picture.source, /title|Front/)
  })

test('an axis written again replaces the title, and only new names replace the names', () => {
  const { x, y } = dataOf('xychart\nx-axis "One" [a]\nx-axis "Two"\ny-axis "Old" 0 --> 3\ny-axis 0 --> 4\nline [1]')
  assert.deepEqual([x, y], [{ title: 'Two', names: ['a'] }, { title: '', range: [0, 4] }])
})

test('colors belong to the series in the order they are written', () => {
  const settings = '---\nconfig:\n  themeVariables:\n    xyChart:\n      plotColorPalette: "#112233, rgb(1, 2, 3)"\n---\n'
  const { own } = read(settings + 'xychart\nline [1]\nbar [2]').picture
  assert.deepEqual(own.map(({ name, color, use }) => [name, color, use]),
    [['plotColorPalette0', '#112233', 'line'], ['plotColorPalette1', 'rgb(1, 2, 3)', 'area']])
})

const palette = (list) => `%%{init: ${JSON.stringify({ themeVariables: { xyChart: { plotColorPalette: list } } })}}%%\n`

test('a later list of colors takes the place of the whole earlier one, unless it has no color', () => {
  const colorsOf = (...lists) => read(lists.map(palette).join('') + 'xychart\nbar [1]\nbar [2]').picture.own.map(({ color }) => color)
  assert.deepEqual(colorsOf('#123, #456', '#abc'), ['#abc'])
  assert.deepEqual(colorsOf('#123, #456', 'url(x)'), ['#123', '#456'])
})

test('a color with a bracket that is never closed is left out with a warning', () => {
  const source = palette('#abc,red(') + 'xychart\nbar [1]\nbar [2]'
  assert.deepEqual(read(source).picture.own.map(({ color }) => color), ['#abc'])
  assert.deepEqual(warned(source).length, 1)
})

test('a list with more colors than series warns only about the ones that count', () => {
  assert.deepEqual(warned(palette('#abc, url(x)') + 'xychart\nbar [1]'), [])
})

test('a list of colors with something else in it keeps the colors, says so and never reaches Mermaid', () => {
  const settings = '---\nconfig:\n  themeVariables:\n    xyChart:\n      plotColorPalette: "#abc, url(x)"\n---\n'
  const { picture, warnings } = read(settings + 'xychart\nbar [1]\nbar [2]')
  assert.deepEqual(picture.own.map(({ color }) => color), ['#abc'])
  assert.deepEqual(warnings.map(({ message }) => message), ['Relay ignores these settings: plotColorPalette.'])
  assert.doesNotMatch(picture.source, /url/)
})

// Places.

test('values are where Mermaid plots them on an axis of numbers', () => {
  const { x, series } = dataOf('xychart\nx-axis 0 --> 10\nline [1, 2, 3]\nline [4, -0]')
  assert.deepEqual(x, { title: '', range: [0, 10] })
  assert.deepEqual(series.map(({ points }) => points),
    [[{ x: '0', y: 1 }, { x: '5', y: 2 }, { x: '10', y: 3 }], [{ x: '0', y: 4 }, { x: '10', y: 0 }]])
})

test('a missing value has no y, a value too many is left out, and both warn at the series', () => {
  const source = 'xychart\nx-axis [a, b]\nline "Few" [1]\nline [1, 2, 3]'
  assert.deepEqual(dataOf(source).series.map(({ points }) => points),
    [[{ x: 'a', y: 1 }, { x: 'b' }], [{ x: 'a', y: 1 }, { x: 'b', y: 2 }]])
  assert.deepEqual(warned(source), [
    ['W_IGNORED', '“Few” has 1 value for 2 names.', 'Give each name one value.', 'line "Few" [1]'],
    ['W_IGNORED', '“Line 2” has 3 values for 2 names.', 'Give each name one value.', 'line [1, 2, 3]'],
  ])
})

test('series above the x axis are one warning at the axis, and the y axis can be anywhere', () => {
  const axis = 'x-axis [a, b, c]'
  assert.deepEqual(warned(`xychart\nbar "A" [1, 2, 3]\nbar "B, b" [1, 2, 3]\nline "C, c" [1, 2, 3]\n${axis}\nbar "D" [1, 2, 3]`), [[
    'W_IGNORED', 'Mermaid places “A”, “B, b” and “C, c” before it reads this axis.',
    'Put the axes above the bars and lines.', axis,
  ]])
  assert.deepEqual(warned(`xychart\n${axis}\nbar "A" [1, 2, 3]\ny-axis "Orders" 0 --> 5`), [])
})

test('names that are used again are told apart where Mermaid reads them, and stay equal in the data', () => {
  const { picture } = read('xychart\nx-axis [M, J, "J", J, "`J`"]\nline [1, 2, 3, 4, 5]')
  assert.equal(picture.source, 'xychart\nx-axis [M, J, "J\u200b", "J\u200b\u200b", "`J`"]\nline [1, 2, 3, 4, 5]')
  assert.deepEqual(picture.data.x.names, ['M', 'J', 'J', 'J', 'J'])
  assert.deepEqual(picture.data.series[0].points.map(({ x }) => x), ['M', 'J', 'J', 'J', 'J'])
})

test('a name with the hidden character in it stays different from the ones Relay hides it in', () => {
  const { picture } = read('xychart\nx-axis ["`A`", "`A`", "`A\u200b`"]\nbar [1, 2, 3]')
  assert.equal(picture.source.split('\n')[1], 'x-axis ["`A`", "`A\u200b\u200b`", "`A\u200b`"]')
})

test('series above and below an axis are all placed on the last one', () => {
  const { picture } = read('xychart\nx-axis [A, B]\nbar [1, 2]\nx-axis 0 --> 10\nline [3, 4]')
  assert.deepEqual(picture.data.x, { title: '', range: [0, 10] })
  for (const { points } of picture.data.series) assert.deepEqual(points.map(({ x }) => x), ['0', '10'])
  assert.match(picture.source, /^xychart\nx-axis \[A, B\]\nx-axis 0 --> 10\nbar/)
})

test('a line break in a name is kept for the drawing, and left out of the table', () => {
  const source = 'xychart\nx-axis ["Week<br>Day 1", B]\nbar [1, 2]'
  assert.deepEqual(read(source).picture.data.x.names, ['Week\nDay 1', 'B'])
  assert.deepEqual(cells(source)[1], ['Week Day 1', '1'])
})

test('places on a long axis of large numbers have a row each', () => {
  assert.deepEqual(cells('xychart\nx-axis 1000000000000 --> 1000000000002\nbar [1, 2, 3]\nline [4, 5]').slice(1),
    [['1000000000000', '1', '4'], ['1000000000001', '2', '–'], ['1000000000002', '3', '5']])
})

for (const [range, values, drawn] of [
  ['0 --> 10', '5, 20, 90', '-0.00009 --> 90'],
  ['10 --> 50', '-5, 20', '-5 --> 50'],
])
  test(`the axis ${range} becomes longer for the values ${values}, and says so`, () => {
    const source = `xychart\ny-axis "Orders" ${range}\nbar [${values}]`
    assert.equal(read(source).picture.source.split('\n').at(-1), 'y-axis "Orders" ' + drawn)
    const furthest = values.includes('90') ? 90 : -5
    assert.deepEqual(warned(source), [['W_IGNORED',
      `The value ${furthest} is outside this axis, so Relay makes the axis longer.`,
      'Write a range with every value in it.', range]])
  })

test('a chart of only lines gets a longer axis too, in its own direction', () => {
  assert.equal(read('xychart\ny-axis 10 --> 0\nline [5, 20]').picture.source.split('\n').at(-1), 'y-axis 20 --> 0')
})

// The range.

for (const [what, statements, line] of [
  ['starts just under zero', 'bar [180, 430]', 'y-axis -0.0005 --> 500'],
  ['is 0 to 1 for zeros', 'bar [0, 0]', 'y-axis -0.000001 --> 1'],
  ['ends at zero under it', 'bar [-5, -1]', 'y-axis -5 --> 0'],
  ['has both sides of zero', 'bar [-1, 5]', 'y-axis -1 --> 5'],
  ['has no exponent for a tiny value', 'bar [0.0000001]', 'y-axis -0.0000000000001 --> 0.0000001'],
  ['has no exponent for 200 digits', `bar [9${'0'.repeat(199)}]`,
    `y-axis -1${'0'.repeat(194)} --> 1${'0'.repeat(200)}`],
  ['has no digits from rounding', 'bar [0.6]', 'y-axis -0.0000006 --> 0.6'],
  ['has whole steps of 0.5', 'bar [2.1]', 'y-axis -0.0000025 --> 2.5'],
  ['covers lines too', 'bar [1]\nline [9]', 'y-axis -0.00001 --> 10'],
  ['leaves out values without a name', 'x-axis [a]\nbar [1, 900]', 'y-axis -0.000001 --> 1'],
  ['keeps a title and its quotes', 'y-axis "a --> b"\nbar [5]', 'y-axis "a --> b" -0.000005 --> 5'],
  ['keeps a title without quotes', 'y-axis Orders a day\nbar [5]', 'y-axis Orders a day -0.000005 --> 5'],
  ['goes up even when its author’s goes down', 'y-axis 500 --> 0\nbar [5]', 'y-axis -0.0005 --> 500'],
  ['keeps the author’s end', 'y-axis "T" 0 --> 3.10\nbar [2]', 'y-axis "T" -0.0000031 --> 3.10'],
])
  test('the range of a chart with bars ' + what, () => {
    const source = 'xychart\n' + statements
    assert.equal(read(source).picture.source, source + '\n' + line)
  })

for (const [what, statements] of [
  ['with only lines', 'line [180, 430]'],
  ['with a range that starts above zero', 'y-axis 100 --> 500\nbar [180]'],
  ['with a range that starts under zero', 'y-axis -5 --> 500\nbar [180]'],
  ['of lines with a range from high to low', 'y-axis 500 --> 0\nline [180]'],
])
  test('a chart ' + what + ' gets no range', () => {
    assert.equal(read('xychart\n' + statements).picture.source, 'xychart\n' + statements)
  })

// Mistakes.

const nothing = ['E_SYNTAX', 'This chart has nothing to draw.', 'Add a line such as bar [12, 18, 9].']
const tooLarge = ['E_LIMIT', 'This number is too large to draw.', 'Write a smaller number.']
const most = (what) => ['E_LIMIT', `A diagram can have up to ${what}.`, 'Split the diagram.']
for (const [what, source, expected] of [
  ['no series', '«xychart»', nothing],
  ['only axes', '«xychart horizontal»\nx-axis [a]', nothing],
  ['the wrong capitals', '«Xychart»\nbar [1]', ['E_SYNTAX', 'Expected xychart.', 'Write xychart in small letters.']],
  ['61 names', `xychart\nx-axis [${list(60, (i) => 'n' + i)}, «last»]\nbar [1]`, most('60 names on an axis')],
  ['61 values', `xychart\nbar [${list(60, String)}, «61»]`, most('60 values in one series')],
  ['61 names on an axis it doesn’t use',
    `xychart\nx-axis [${list(60, () => 'A')}, «A»]\nx-axis [A, B]\nbar [1, 2]`, most('60 names on an axis')],
  ['61 values for two names', `xychart\nx-axis [A, B]\nbar [${list(60, String)}, «61»]`, most('60 values in one series')],
  ['an axis without a length', 'xychart\ny-axis «0 --> 0»\nbar [0, 2]',
    ['E_SYNTAX', 'This axis starts and ends at 0.', 'Write a range such as 0 --> 100.']],
  ['9 series', 'xychart\n' + 'line [1]\n'.repeat(8) + '«bar [2]»', most('8 bars and lines')],
  ['a value over 1e300', `xychart\nbar [1, «${'9'.repeat(301)}»]`, tooLarge],
  ['a range over 1e300', `xychart\nx-axis «0 --> ${'9'.repeat(400)}»\nbar [1]`, tooLarge],
  ['a name of 81 letters', `xychart\nx-axis ["«${'n'.repeat(81)}»"]\nbar [1]`,
    ['E_LIMIT', 'Text exceeds 80 code points.', 'Shorten the text.']],
])
  test('a chart with ' + what + ' is refused at its token', () => assert.deepEqual(refused(source), expected))

for (const [what, source, repair] of [
  ['an exponent', 'xychart\nbar [1«e»3]', 'Write plain numbers with commas between them, as in [12, 18, 9].'],
  ['no values', 'xychart\nbar [«]»', 'Write a plain number here, such as 1000 or 3.5.'],
  ['half a range', '«xychart»\nx-axis 0 -->', 'Write a plain number here, such as 1000 or 3.5.'],
  ['an empty list of names', 'xychart\nx-axis [«]»\nbar [1]', 'Write names such as [Jan, Feb, Mar].'],
])
  test('Mermaid’s own error for ' + what + ' has a repair', () => {
    const [code, message, said] = refused(source)
    assert.deepEqual([code, said], ['E_SYNTAX', repair])
    assert.match(message, /^Expected /)
  })

test('60 names, 60 values and 8 series are read', () => {
  const { x, series } = dataOf(`xychart\nx-axis [${list(60, (i) => 'n' + i)}]\n` + `bar [${list(60, String)}]\n`.repeat(8))
  assert.deepEqual([x.names.length, series.length, series[7].points.length], [60, 8, 60])
})

// The table.

test('the table has a column for each series, and a screen reader hears the same', () => {
  const source = 'xychart\nx-axis "Month" [Jan, Feb]\nbar "2027" [180, 42 "record"]\nline [200]'
  assert.equal(words(source).label, 'See the numbers')
  assert.deepEqual(cells(source), [['Month', '2027', 'Line 1'], ['Jan', '180', '200'], ['Feb', '42 (record)', '–']])
  assert.equal(words(source).spoken, 'By Month. Jan: 2027 180, Line 1 200. Feb: 2027 42 (record), Line 1 –.')
})

for (const [what, titles, caption, lead] of [
  ['both axes', 'x-axis "Time (s)" [1]\ny-axis "Temperature (C)"', 'Temperature (C)', 'Temperature (C) by Time (s). '],
  ['the y axis alone', 'y-axis "Temperature (C)"', 'Temperature (C)', 'Temperature (C). '],
  ['no axis', '', undefined, ''],
  ['a y axis called like a column', 'y-axis "Room A"', undefined, ''],
])
  test('the words say what the numbers measure, with a title on ' + what, () => {
    const { html, spoken } = words(`xychart\n${titles}\nline "Room A" [20]\nline "Room B" [18]`)
    assert.equal(/<caption>(.*?)<\/caption>/.exec(html)?.[1], caption)
    assert.equal(spoken, lead + '1: Room A 20, Room B 18.')
  })

test('series on an axis of numbers share the places they have in common, in the order of the axis', () => {
  assert.deepEqual(cells('xychart\nx-axis 0 --> 10\nline "A" [1, 2]\nline "B" [3, 4, 5]'),
    [['Name', 'A', 'B'], ['0', '1', '3'], ['5', '–', '4'], ['10', '2', '5']])
  assert.deepEqual(cells('xychart\nx-axis 10 --> 0\nline "A" [1, 2]\nline "B" [3, 4, 5]').map(([place]) => place),
    ['Name', '10', '5', '0'])
  assert.deepEqual(cells('xychart\nx-axis 0 --> 0.6\nline [1, 2, 3, 4, 5, 6, 7]').map(([place]) => place),
    ['Name', '0', '0.1', '0.2', '0.3', '0.4', '0.5', '0.6'])
})

test('two names that are the same have a row each', () => {
  assert.deepEqual(cells('xychart\nx-axis [a, b, a]\nbar "N" [1, 2, 3]'),
    [['Name', 'N'], ['a', '1'], ['b', '2'], ['a', '3']])
})

for (const [what, statements, names] of [
  ['the y axis when it’s alone', 'y-axis "Orders"\nbar [1]', ['Orders']],
  ['its kind when the axis has no title', 'bar [1]', ['Bars 1']],
  ['its kind and number next to others', 'y-axis "Orders"\nbar [1]\nline [1]\nbar [1]', ['Bars 1', 'Line 1', 'Bars 2']],
])
  test('a series without a name is called after ' + what, () => {
    assert.deepEqual(cells('xychart\n' + statements)[0], ['Name', ...names])
  })

test('the table groups amounts but keeps years and labels intact', () => {
  assert.deepEqual(cells('xychart\nx-axis 2019 --> 2021\nbar [0.0000001, 1000000 "peak", 3]').slice(1),
    [['2019', '0.0000001'], ['2020', '1,000,000 (peak)'], ['2021', '3']])
})

test('the table writes tiny places on an axis of numbers as the axis does', () => {
  assert.deepEqual(cells('xychart\nx-axis 0 --> 0.0000005\nbar [1, 2, 3]').slice(1).map(([place]) => place),
    ['0', '0.00000025', '0.0000005'])
})
