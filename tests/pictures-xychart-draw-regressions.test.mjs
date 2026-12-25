/** How numbers, names and annotations fit around a chart. */
import assert from 'node:assert/strict'
import { after, before, test } from 'node:test'
import { compile } from '@steamfield/relay'
import { layout } from '@steamfield/relay/layout'
import { prepareDocument } from '@steamfield/relay/publish'
import { parse } from '@steamfield/relay/source'
import { pictureWords } from '../dist/render/picture-text.js'
import { chromium } from 'playwright-core'
import { value } from './fixtures.mjs'
import { typeExamples } from './pictures-types-fixtures.mjs'

const { view: example } = typeExamples.xychart
const abc = ['A', 'B', 'C']

function chart({ names = abc, series, range, header = 'xychart', options = {}, x = '' }) {
  const data = {
    kind: 'xychart', ...(header.endsWith('horizontal') && { isLying: true }),
    x: { title: '', ...(x ? { range: x.slice(7).split(' --> ').map(Number) } : { names }) },
    y: { title: '', ...(range && { range: range.split(' --> ').map(Number) }) },
    series: series.map(({ type = 'bar', name = '', values }) => ({
      type, name, points: values.map((y, i) => ({ x: names[i] ?? String(i), ...(y !== undefined && { y }) })),
    })),
  }
  return { ...example, picture: { ...example.picture, options, data } }
}

const svgOf = async (view, width = 720) => value(await layout(view, width)).picture.svg
const numbers = (pattern, svg) => [...svg.matchAll(pattern)].map((match) => match.slice(1).map(Number))

/** The bars of each series, in the order they are drawn. */
function barsIn(svg) {
  const bars = []
  const rects = /<rect x="([^"]+)" y="([^"]+)" width="([^"]+)" height="([^"]+)" fill="@face"/g
  for (const [, x, y, width, height] of svg.split('<g ')[0].matchAll(rects))
    bars.push({ x: +x, y: +y, width: +width, height: +height })
  return bars
}
const near = (actual, expected, what) => assert.ok(Math.abs(actual - expected) < 0.1, `${what}: ${actual}, not ${expected}`)

const valuesIn = svg => [...svg.matchAll(/<text[^>]*font-weight="600"[^>]*>([^<]*)</g)].map(m => m[1])

test('two bar series, and an author who turns values off, get none', async () => {
  const one = { values: [10, 25, 50] }
  assert.deepEqual(valuesIn(await svgOf(chart({ series: [one, one], options: { showDataLabel: true } }))), [])
  assert.deepEqual(valuesIn(await svgOf(chart({ series: [one], options: { showDataLabel: false } }))), [])
})

test('values the author wants beside the bars stay beside a short one', async () => {
  const options = { showDataLabel: true, showDataLabelOutsideBar: true }
  const svg = await svgOf(chart({ series: [{ values: [4, 25, 40] }], options }))
  assert.deepEqual(valuesIn(svg), ['4', '25', '40'])
})

test('the author’s size is used, and a narrow column keeps its proportions down to 160 px high', async () => {
  const sizes = async (options, width) => {
    const { width: w, height: h } = value(await layout(chart({ series: [{ values: [10, 20, 30] }], options }), width))
    return [w, h]
  }
  assert.deepEqual(await sizes({ width: 900, height: 500 }, 1088), [900, 500])
  assert.deepEqual(await sizes({ width: 900, height: 500 }, 450), [450, 250])
  assert.deepEqual(await sizes({}, 1088), [720, 340])
  assert.deepEqual(await sizes({}, 288), [288, 160])
})

test('words beside a point don’t make a chart scroll in a column of its own width', async () => {
  const view = chart({ series: [{ type: 'line', values: [10, 20, 30] }] })
  view.picture.data.series[0].points[0].label = 'low'
  const drawn = value(await layout(view, 720))
  assert.equal(drawn.width, 720)
  assert.match(drawn.picture.svg, /font-size="13"[^>]*>low</)
})

let browser
before(async () => (browser = await chromium.launch()))
after(() => browser?.close())

/** Every text of a drawing as the browser places it: its corners, and the middle of its end. */
async function textsOf(svg) {
  const page = await browser.newPage()
  try {
    const plain = svg.replace(/viewBox="(\S+) (\S+) (\S+) (\S+)"/, '$& width="$3" height="$4"').replaceAll(/="@[\w-]+"/g, '="#000"')
    await page.setContent(`<style>body{margin:0}</style>${plain}`)
    return await page.evaluate(() => {
      const root = document.querySelector('svg')
      const { x, y, width, height } = root.viewBox.baseVal
      const texts = [...root.querySelectorAll('text')].map((text) => {
        const box = text.getBBox()
        const { x: left, width: w } = box
        // The box is as high as the font's tallest letter, which differs between fonts. Numbers and names fill its middle.
        const h = box.height * 0.6
        const top = box.y + box.height * 0.2
        const place = text.getCTM()
        const at = (px, py) => {
          const { x: ax, y: ay } = new DOMPoint(px, py).matrixTransform(place)
          return [ax, ay]
        }
        const corners = [at(left, top), at(left + w, top), at(left + w, top + h), at(left, top + h)]
        return { words: text.textContent, corners, end: at(left + w, top + h / 2), start: at(left, top + h / 2), height: h }
      })
      const marks = [...root.querySelectorAll('rect, line, path, circle')].map(node => {
        const box = node.getBoundingClientRect()
        return { left: box.left, right: box.right, top: box.top, bottom: box.bottom }
      })
      return { box: { x, y, width, height }, texts, marks }
    })
  } finally {
    await page.close()
  }
}
/** Whether two rectangles cover each other, turned or not, by looking for a line between them. */
function overlap(a, b) {
  const sides = [a, b].flatMap(([p, q, , s]) => [[q[0] - p[0], q[1] - p[1]], [s[0] - p[0], s[1] - p[1]]])
  return sides.every(([dx, dy]) => {
    const spans = [a, b].map((corners) => corners.map(([x, y]) => x * dx + y * dy))
    const [first, second] = spans.map((all) => [Math.min(...all), Math.max(...all)])
    const slack = 0.5 * Math.hypot(dx, dy)
    return first[0] < second[1] - slack && second[0] < first[1] - slack
  })
}
async function assertApart(svg, names) {
  const { box, texts, marks } = await textsOf(svg)
  for (const m of marks)
    assert.ok(m.left >= 0 && m.top >= 0 && m.right <= box.width + 0.1 && m.bottom <= box.height + 0.1)
  for (const [i, { words, corners }] of texts.entries()) {
    // A letter is narrower than its place in the line, and by how much depends on the reader's font.
    for (const [x, y] of corners)
      assert.ok(x > -2 && y > -1 && x < box.width + 2 && y < box.height + 1, `“${words}” is cut off`)
    for (const other of texts.slice(i + 1)) assert.ok(!overlap(corners, other.corners), `“${words}” covers “${other.words}”`)
  }
  // A name beside a lying bar can wrap, and its lines follow one another.
  const drawn = ' ' + texts.map(({ words }) => words).join(' ') + ' '
  for (const name of names) assert.ok(drawn.includes(` ${name.replaceAll('\n', ' ')} `), `“${name}” is missing`)
  return texts
}
const months = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December']
const long = 'A name of eighty characters that goes on and on until it has all of them, really.'.slice(0, 80)
const many = Array.from({ length: 60 }, (_, i) => `Week ${i + 1}`)
const nameSets = { 'six short names': months.slice(0, 6), 'twelve names': months, 'sixty names': many, 'a long name first': [long, 'B', 'C'], 'names of two and three lines': ['North\nEast', 'South\nWest coast', 'C', 'D', 'E', 'F', 'G', 'H\nI\nJ', 'J', 'K'] }
for (const header of ['xychart', 'xychart horizontal'])
  for (const [title, names] of Object.entries(nameSets))
    for (const width of [720, 328])
      test(`${header} at ${width} has ${title} apart and complete`, async () => {
        const series = [{ values: names.map((_, i) => (i % 5) * 10 + 10) }]
        await assertApart(await svgOf(chart({ header, names, series, options: { showDataLabel: false } }), width), names)
      })

test('every turned name ends under the middle of its bar', async () => {
  const names = ['A longer name', 'Two lines of words', 'Another long name', 'Short', 'One more long name', 'The last long name']
  const svg = await svgOf(chart({ names, series: [{ values: [10, 20, 30, 40, 50, 25] }], options: { showDataLabel: false } }), 328)
  const bars = barsIn(svg)
  const { box, texts } = await textsOf(svg)
  for (const [i, name] of names.entries()) {
    const { end } = texts.find(({ words }) => words === name.replace('\n', ''))
    const middle = bars[i].x + bars[i].width / 2 - box.x
    assert.ok(Math.abs(end[0] - middle) < 2, `“${name}” ends at ${end[0]}, and its bar is at ${middle}`)
  }
})

test('turned names make a chart higher, so the bars keep their height', async () => {
  const highest = async (names) => {
    const bars = barsIn(await svgOf(chart({ names, series: [{ values: [10, 20, 50] }] })))
    return Math.max(...bars.map(({ height }) => height))
  }
  assert.ok((await highest([long, 'B', 'C'])) >= (await highest(abc)) - 10)
})

test('numbers along either axis stay clear of each other and keep the zero', async () => {
  const x = 'x-axis 1000000 --> 9000000'
  await assertApart(await svgOf(chart({ x, series: [{ type: 'line', values: [10, 20, 30] }] }), 328), [])
  const lying = chart({ header: 'xychart horizontal', range: '-3000000 --> 5000000', series: [{ values: [-1e6, 2e6, 3e6] }] })
  await assertApart(await svgOf(lying, 328), ['0', ...abc])
  await assertApart(await svgOf(chart({ range: '-30 --> 50', series: [{ values: [10, -20, 30] }] }), 328), ['0', ...abc])
})

test('words on a line in a color that is too pale for words have a warning of their own', async () => {
  const config = '---\nconfig:\n  themeVariables:\n    xyChart:\n      plotColorPalette: "#888888"\n---\n'
  const warned = async (line) => {
    const source = '```mermaid\n' + config + `xychart\nline "Revenue" [${line}]\n%%@relay 1\n\`\`\`\n`
    return value(await prepareDocument(source)).diagnostics.map(({ code, message }) => [code, message])
  }
  assert.deepEqual(await warned('10 "before", 12'), [
    ['W_CONTRAST', 'Relay replaced text color #888888 in the light still drawing because it was hard to see.'],
  ])
  assert.deepEqual(await warned('10, 12'), [])
})

test('bars with the same name each have a place of their own', async () => {
  const { svg } = value(await compile('xychart\nx-axis [J, F, M, A, M, J]\nbar [1, 2, 3, 4, 5, 6]')).layouts.wide.picture
  const bars = barsIn(svg)
  const places = bars.map(({ x }) => x)
  assert.equal(new Set(places).size, 6)
  assert.deepEqual(places, places.toSorted((a, b) => a - b))
  assert.doesNotMatch(svg, /\u200b/)
})

test('a larger value has a longer bar when its author’s axis goes down', async () => {
  const { svg } = value(await compile('xychart\nx-axis [A, B]\ny-axis 500 --> 0\nbar [100, 400]')).layouts.wide.picture
  const [small, large] = barsIn(svg)
  near(large.height, 4 * small.height, 'the bar of 400')
})

for (const header of ['xychart', 'xychart horizontal'])
  for (const mode of ['wide', 'compact'])
    test(`names of points stay inside, apart, and off the ${mode} ${header}’s numbers`, async () => {
      const source = header + '\nx-axis [Q1, Q2, Q3, Q4]\ny-axis 0 --> 100\n'
        + 'line [25 "Launch in Europe", 30 "Launch in Asia", 45, 90 "The target for this year"]\n'
        + 'line [25 "The same place", 60, 50, 92 "Another end"]'
      const { svg } = value(await compile(source)).layouts[mode].picture
      await assertApart(svg, ['Q1', 'Q4'])
      const table = pictureWords(value(parse(source))).html
      for (const name of ['Launch in Europe', 'The same place', 'The target for this year', 'Another end'])
        assert.ok(table.includes(name), name)
    })

test('names of points don’t make a chart wider than a phone', async () => {
  const name = 'Long name '.repeat(3) + 'end'
  const scene = value(await compile(`xychart\nx-axis [Q1, Q2, Q3]\nline [25 "${name}", 45, 90 "${name}"]`))
  assert.equal(scene.layouts.compact.width, 328)
})

for (const header of ['xychart', 'xychart horizontal'])
  for (const plots of [1, 2])
    test(`sixty places without names keep the bars of ${plots} series in an ${header} apart`, async () => {
      const values = Array.from({ length: 60 }, (_, i) => (i % 2 ? 10 : 1)).join(', ')
      const source = header + `\nbar [${values}]`.repeat(plots)
      for (const { picture } of Object.values(value(await compile(source)).layouts)) {
        const [start, breadth] = header === 'xychart' ? ['x', 'width'] : ['y', 'height']
        const bars = barsIn(picture.svg).toSorted((a, b) => a[start] - b[start])
        assert.equal(bars.length, 60 * plots)
        for (const [i, bar] of bars.slice(1).entries())
          assert.ok(bars[i][start] + bars[i][breadth] <= bar[start] + 0.01, `bar ${i} runs into the next`)
      }
    })

test('names of two and three lines have room on a phone', async () => {
  const names = Array.from({ length: 10 }, (_, i) => `"Week<br>Day ${i + 1}"`).join(', ')
  const { svg } = value(await compile(`xychart\nx-axis [${names}]\nbar [1, 2, 3, 4, 5, 6, 7, 8, 9, 10]`)).layouts.compact.picture
  assert.ok(numbers(/viewBox="0 [-\d.]+ ([\d.]+)/g, svg)[0][0] > 328)
})

test('a chart much wider than it is high can be drawn in a narrow column', async () => {
  const source = '---\nconfig:\n  xyChart:\n    width: 2000\n    height: 200\n---\nxychart\nx-axis [A, B, C]\nbar [-3, 0, 6]'
  value(await layout(value(parse(source)), 328))
})

test('the name of a point stays clear of the values on the bars', async () => {
  for (const header of ['xychart', 'xychart horizontal']) {
    const source = `${header}\nx-axis [A, B, C]\nbar [10, 20, 30]\nline [25 "Goal", 10, 15]`
    const { layouts } = value(await compile(source))
    for (const { picture } of Object.values(layouts)) await assertApart(picture.svg, ['Goal', '10', '20', '30'])
  }
})

test('the name of a point stays clear of the dot of another line', async () => {
  const { layouts } = value(await compile('xychart\nx-axis [A]\ny-axis 0 --> 100\nline [50 "Goal"]\nline [53.4]'))
  for (const { picture } of Object.values(layouts)) {
    const plot = picture.svg.split('<g ')[0]
    const dots = numbers(/<circle cx="[-\d.]+" cy="([-\d.]+)" r="5" fill="@face"/g, plot).map(([y]) => y)
    const [[baseline]] = numbers(/<text x="[^"]+" y="([^"]+)"[^>]*>Goal</g, plot)
    const name = baseline - 5
    assert.equal(dots.length, 2)
    assert.ok(dots.every((dot) => Math.abs(dot - name) >= 9), `${name} beside ${dots}`)
  }
})

test('a gap interrupts the line and a single point has a dot', async () => {
  const svg = await svgOf(chart({ series: [{ type: 'line', values: [8, undefined, 9] }] }))
  assert.equal(svg.match(/<circle [^>]+fill="@fill1"/g).length, 2)
  assert.doesNotMatch(svg, /<path/)
})

test('a falling scale and independent numeric series keep their ends', async () => {
  const series = [{ type: 'line', values: [1, 2, 9] }, { type: 'line', values: [1, 9] }]
  const svg = await svgOf(chart({ x: 'x-axis 1 --> 11', range: '9 --> 1', series }))
  const dots = numbers(/<circle cx="([\d.]+)" cy="([\d.]+)" r="5" fill="@face"/g, svg.split('<g ')[0])
  assert.deepEqual(dots.slice(3), [dots[0], dots[2]])
  near(dots[1][0], (dots[0][0] + dots[2][0]) / 2, 'halfway')
  assert.ok(dots[0][1] < dots[2][1])
  await assertApart(svg, ['1', '11', '9'])
})

test('nonround ends, thousands and fractions keep their precision', async () => {
  const svg = await svgOf(chart({ range: '1000.5 --> 4040', series: [{ values: [1300, 2500.5, 4000] }] }))
  await assertApart(svg, ['1,000.5', '4,040.0', '1,300.0', '2,500.5', '4,000.0'])
  const [first] = barsIn(svg)
  near(first.y + first.height, numbers(/<line x1="[^"]+" y1="([^"]+)"/g, svg)[0][0], 'baseline')
})

for (const type of ['bar', 'line']) for (const amount of [0, 4, -5, 1e300, 1e-9])
  test(`equal ${type} values of ${amount} have a finite scale`, async () => {
    const svg = await svgOf(chart({ series: [{ type, values: [amount, amount, amount] }] }))
    assert.doesNotMatch(svg, /NaN|Infinity/)
    const ticks = [...svg.matchAll(/fill="@muted"[^>]*>([^<]+)</g)].map(m => m[1])
    assert.ok(ticks.length >= 3 && ticks.length <= 6)
    assert.equal(new Set(ticks).size, ticks.length)
    if (type === 'bar' && amount === 0) assert.ok(barsIn(svg).every(b => b.height === 0))
    await assertApart(svg, abc)
  })

test('eight series of sixty fit the drawing limits on a phone', async () => {
  for (const type of ['line', 'bar']) {
    const series = Array.from({ length: 8 }, (_, i) => ({ type, values: many.map((_, j) => i + j) }))
    const svg = await svgOf(chart({ names: many, series }), 328)
    assert.equal((svg.split('<g ')[0].match(/fill="@face"/g) ?? []).length, 480)
    await assertApart(svg, many)
  }
})

test('all eight axis colors reach their marks and settings can turn bars sideways', async () => {
  const keys = ['xAxis', 'yAxis'].flatMap(axis => ['Title', 'Label', 'Line', 'Tick'].map(k => axis + k + 'Color'))
  const settings = { xyChart: { chartOrientation: 'horizontal' },
    themeVariables: { xyChart: Object.fromEntries(keys.map(k => [k, '#454545'])) } }
  const source = '%%{init: ' + JSON.stringify(settings) + '}%%\nxychart\nx-axis "Date" [A, B]\ny-axis "Bikes"\nbar [2, 4]'
  const { svg } = value(await compile(source)).layouts.wide.picture
  for (const i of keys.keys()) assert.ok(svg.includes('@own' + i), keys[i])
  assert.ok(barsIn(svg)[1].width > barsIn(svg)[1].height)
})

test('an author can label the end of a bar too', async () => {
  const { layouts } = value(await compile('xychart\nx-axis [A, B]\nbar [10 "Launch", 50]'))
  for (const { picture } of Object.values(layouts)) await assertApart(picture.svg, ['Launch'])
})

for (const header of ['xychart', 'xychart horizontal'])
  test(`long titles wrap without widening the ${header} on a phone`, async () => {
    const title = 'Customers who came back within a month (thousands)'
    const source = header + '\nx-axis "' + title + '" [A,B,C,D]\ny-axis "' + title + '"\nbar [1,2,3,4]'
    const { width, picture } = value(await compile(source)).layouts.compact
    assert.equal(width, 328)
    const texts = await assertApart(picture.svg, ['A', 'D'])
    assert.equal(texts.map(t => t.words).join(' ').split(title).length, 3)
  })

test('years stay ungrouped and small amounts do not change the notation of other values', async () => {
  const series = [{ values: [1e-7, 1000000, 3] }]
  await assertApart(await svgOf(chart({ x: 'x-axis 2019 --> 2024', series })),
    ['2019', '2024', '0.0000001', '1,000,000', '3', '0'])
  const tiny = await svgOf(chart({ series: [{ values: [1e-9, 5e-9] }] }))
  await assertApart(tiny, ['0', '0.000000001', '0.000000005'])
})

for (const [type, count] of [['line', 4], ['bar', 8]])
  test(`compile ${count} ${type} series with sixty annotated points each`, async () => {
    const series = Array.from({ length: count }, (_, i) => type + ' [' +
      many.map((_, j) => (i + j + 1) + ' "note ' + j + '"').join(', ') + ']')
    const { layouts } = value(await compile(['xychart', ...series].join('\n')))
    for (const { picture } of Object.values(layouts))
      assert.equal(picture.svg.split('<g ')[0].match(/fill="@face"/g).length, count * 60)
  })

test('a label with no free space around its mark goes on the bar behind it or above the tallest bar', async () => {
  const goal = 'xychart\nx-axis [Jan, Feb, Mar]\ny-axis 0 --> 200\nbar "Shipped" [120, 150, 180]\n' +
    'line "Goal" [130, 140, 150 "new goal"]'
  const record = 'xychart\nx-axis [Jan, Feb, Mar, Apr]\nbar [40, 30, 20, 60 "record"]'
  for (const [source, label] of [[goal, 'new goal'], [record, 'record']])
    for (const { picture } of Object.values(value(await compile(source)).layouts))
      await assertApart(picture.svg, [label])
})

test('a point whose label fits nowhere near it keeps the label in the correct row', async () => {
  const label = 'the goal we agreed on with every shop in the spring'
  const scene = value(await compile('xychart\nx-axis [Jan, Feb, Mar]\nbar "Shipped" [120, 150, 180]\n' +
    'line "Goal" [130, 140, 150 "' + label + '"]'))
  assert.ok(!scene.layouts.compact.picture.svg.includes('the goal we'))
  assert.ok(pictureWords(scene).html.includes('Mar</th><td>180</td><td>150 (' + label + ')</td>'))
})

test('a label is drawn where a bar and a line, or two lines, have the same value', async () => {
  const bars = 'xychart\nbar [5000, 6000, 7500, 8200]\nline [5000, 6000 "Sale", 7500, 8200 "Record"]'
  const lines = 'xychart\nline [20, 40 "On plan", 60]\nline [20, 40, 80]'
  for (const [source, names] of [[bars, ['Sale', 'Record']], [lines, ['On plan']]])
    for (const { picture } of Object.values(value(await compile(source)).layouts)) await assertApart(picture.svg, names)
})

test('the label of a lying bar is level with its own bar, past its end', async () => {
  const source = 'xychart horizontal\nx-axis [North, South, East]\nbar "2024" [40, 55, 52]\n' +
    'bar "2025" [50 "Opened", 95 "Sale", 60 "Fair"]'
  const page = await browser.newPage()
  for (const { picture } of Object.values(value(await compile(source)).layouts)) {
    await page.setContent(picture.svg)
    const faces = await page.locator('svg > rect[stroke]').evaluateAll((nodes) => nodes.map((n) => {
      const { x, y, width, height } = n.getBBox()
      return { x, y, width, height }
    }))
    let drawn = 0
    for (const [i, label] of ['Opened', 'Sale', 'Fair'].entries()) {
      const text = page.getByText(label, { exact: true })
      if (!await text.count()) continue
      drawn++
      const box = await text.evaluate((n) => {
        const { x, y, height } = n.getBBox()
        return { x, y, height }
      })
      const middle = box.y + box.height / 2
      const level = faces.filter((face) => face.y <= middle && middle <= face.y + face.height)
      assert.deepEqual(level, [faces[i + 3]], label)
      assert.ok(box.x >= level[0].x + level[0].width, label)
    }
    assert.ok(drawn >= 2)
  }
  await page.close()
})
