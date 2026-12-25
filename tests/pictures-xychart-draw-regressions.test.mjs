/** What Relay changes in Mermaid's XY charts: bars have to stand for their numbers, and names have to be readable. */
import assert from 'node:assert/strict'
import { after, before, test } from 'node:test'
import { compile } from '@steamfield/relay'
import { layout } from '@steamfield/relay/layout'
import { prepareDocument } from '@steamfield/relay/publish'
import { parse } from '@steamfield/relay/source'
import { chromium } from 'playwright-core'
import { seriesLegend } from '../dist/render/picture-legend.js'
import { pictures } from '../dist/render/picture.js'
import { drawing } from '../dist/render/drawing.js'
import { adjustXyChart } from '../dist/picture/arrange/xychart-adjust.js'
import { platesFor } from '../dist/render/plates.js'
import { value } from './fixtures.mjs'
import { light, team } from './palettes.mjs'
import { typeExamples } from './pictures-types-fixtures.mjs'

const { view: example } = typeExamples.xychart
const abc = ['A', 'B', 'C']

/** A chart as its reader hands it over. `range` is the line the reader adds. */
function chart({ names = abc, series, range = '-0.0005 --> 50', header = 'xychart', options = {}, own = [], x = '' }) {
  const axis = x || `x-axis [${names.map((name) => `"${name.replaceAll('\n', '<br>')}"`).join(', ')}]`
  const plots = series.map(({ type = 'bar', name = '', values }) => `${type} "${name}" [${values.join(', ')}]`)
  return {
    ...example,
    picture: {
      kind: 'xychart',
      source: [header, axis, ...plots, `y-axis ${range}`].join('\n'),
      options,
      own,
      data: {
        kind: 'xychart',
        x: { title: '', ...(x ? {} : { names }) },
        y: { title: '' },
        series: series.map(({ type = 'bar', name = '', values }) => ({
          type,
          name,
          points: values.map((y, i) => ({ x: names[i] ?? String(i), y })),
        })),
      },
    },
  }
}
const svgOf = async (view, width = 720) => value(await layout(view, width)).picture.svg
const numbers = (pattern, svg) => [...svg.matchAll(pattern)].map((match) => match.slice(1).map(Number))

/** The bars of each series, in the order they are drawn. */
function barsIn(svg) {
  const groups = new Map()
  const rects = /<rect x="([^"]+)" y="([^"]+)" width="([^"]+)" height="([^"]+)" fill="@(\w+)"/g
  for (const [, x, y, width, height, role] of svg.matchAll(rects))
    groups.set(role, [...(groups.get(role) ?? []), { x: +x, y: +y, width: +width, height: +height }])
  return [...groups.values()]
}
/** Where the drawing has the numbers of its value axis, which say what a bar's length means. */
function scaleOf(svg, isLying) {
  const anchored = isLying ? 'dominant-baseline="text-before-edge" text-anchor="middle"' : 'dominant-baseline="middle" text-anchor="end"'
  const labels = numbers(new RegExp(`${anchored} transform="translate\\(([-\\d.]+),([-\\d.]+)\\) rotate\\(0\\)">(-?[\\d.]+)</text>`, 'g'), svg)
    .map(([x, y, number]) => ({ at: isLying ? x : y, number }))
  const [one, other] = [labels[0], labels.at(-1)]
  return (number) => one.at + ((number - one.number) * (other.at - one.at)) / (other.number - one.number)
}
/** Where a name of one letter is along its axis, which is the middle of its bars. */
const middleOf = (svg, name, isLying) =>
  numbers(new RegExp(`translate\\(([-\\d.]+),([-\\d.]+)\\) rotate\\(0\\)">${name}<`, 'g'), svg)[0][isLying ? 1 : 0]
const axisLineIn = (svg) => numbers(/<path d="M([-\d.]+),([-\d.]+)L([-\d.]+),([-\d.]+)" fill="none" stroke="@line"/g, svg)[0]
const near = (actual, expected, what) => assert.ok(Math.abs(actual - expected) < 0.1, `${what}: ${actual}, not ${expected}`)

const charts = {
  'values above zero': { range: '-0.0005 --> 50', values: [[10, 25, 50], [40, 5, 30], [20, 45, 15]] },
  'values below zero': { range: '-50 --> 0', values: [[-10, -25, -50], [-40, -5, -30], [-20, -45, -15]] },
  'values on both sides': { range: '-30 --> 50', values: [[10, -25, 50], [-30, 5, 30], [20, -15, -5]] },
  'zeros': { range: '-0.0005 --> 50', values: [[0, 25, 0], [40, 0, 0], [0, 0, 15]] },
  'only zeros': { range: '-0.000001 --> 1', values: [[0, 0, 0], [0, 0, 0], [0, 0, 0]] },
  'missing values': { range: '-30 --> 50', values: [[10, 25], [-20], [30, -15, 40]] },
}
for (const header of ['xychart', 'xychart horizontal'])
  for (const [name, { range, values }] of Object.entries(charts))
    for (const count of [1, 2, 3])
      test(`${header} with ${name} draws ${count} bar series to scale, side by side`, async () => {
        const isLying = header.endsWith('horizontal')
        const svg = await svgOf(chart({ header, range, series: values.slice(0, count).map((one) => ({ values: one })) }))
        const scale = scaleOf(svg, isLying)
        const [start, length, along, thick] = isLying ? ['x', 'width', 'y', 'height'] : ['y', 'height', 'x', 'width']
        const middles = abc.map((name) => middleOf(svg, name, isLying))
        const series = barsIn(svg)
        assert.deepEqual(series.map((bars) => bars.length), values.slice(0, count).map((one) => one.length))
        for (const [s, bars] of series.entries())
          for (const [i, bar] of bars.entries()) {
            const ends = [scale(0), scale(values[s][i])].sort((a, b) => a - b)
            near(bar[start], ends[0], `start of ${values[s][i]}`)
            near(bar[start] + bar[length], ends[1], `end of ${values[s][i]}`)
            if (values[s][i] === 0) assert.equal(bar[length], 0)
            const first = middles[i] - (count * bar[thick]) / 2
            near(bar[along], first + s * bar[thick], `place of series ${s + 1}`)
          }
        const [x1, y1, x2, y2] = axisLineIn(svg)
        for (const at of isLying ? [x1, x2] : [y1, y2]) near(at, scale(0), 'the axis line')
      })

test('the bars of one place keep to the middle of it, whatever lines the chart has', async () => {
  const lines = [{ type: 'line', values: [20, 30, 40] }]
  const svg = await svgOf(chart({ series: [...lines, { values: [10, 20, 30] }, ...lines, { values: [40, 30, 20] }] }))
  const [[first], [second]] = barsIn(svg)
  const [[, x]] = svg.matchAll(/<path d="M([\d.]+),[^"]*" fill="none" stroke="@line1"/g)
  near(second.x, Number(x), 'where the bars meet')
  near(first.x + first.width, Number(x), 'where the bars meet')
})

test('a line written above the bars is drawn in front of them', async () => {
  const svg = await svgOf(chart({ series: [{ type: 'line', values: [20, 30, 40] }, { values: [30, 40, 50] }] }))
  assert.ok(svg.indexOf('stroke="@line1"') > svg.lastIndexOf('fill="@fill1"'))
})

test('the axis line stays at the edge when the author’s range has no zero', async () => {
  const svg = await svgOf(chart({ range: '100 --> 500', series: [{ values: [180, 210, 430] }] }))
  const [[first]] = barsIn(svg)
  assert.ok(Math.abs(axisLineIn(svg)[1] - (first.y + first.height)) <= 1.5)
  assert.ok(first.height > 0)
})

test('the axis line stays under the bars when the author’s range runs down to zero', async () => {
  const svg = await svgOf(chart({ range: '50 --> 0', series: [{ values: [10, 20, 30] }] }))
  const [[first]] = barsIn(svg)
  assert.ok(Math.abs(axisLineIn(svg)[1] - (first.y + first.height)) <= 1.5)
})

/** Mermaid writes a value in ink when it puts it beside its bar. */
const valuesIn = (svg, role = '(?:on-fill1|ink)') =>
  [...svg.matchAll(new RegExp(`fill="@${role}"[^>]*>([^<]*)<`, 'g'))].map(([, words]) => words)

test('values are written only in bars that are large enough for them', async () => {
  assert.deepEqual(valuesIn(await svgOf(chart({ series: [{ values: [2, 25, 50] }] }))), ['25', '50'])
  const lying = chart({ header: 'xychart horizontal', range: '-0.0005 --> 5000', series: [{ values: [120, 2500, 4000] }] })
  assert.deepEqual(valuesIn(await svgOf(lying)), ['2500', '4000'])
  assert.deepEqual(valuesIn(await svgOf(chart({ range: '-50 --> 0', series: [{ values: [-2, -25, -50] }] }))), ['-25', '-50'])
})

test('two bar series, and an author who turns values off, get none', async () => {
  const one = { values: [10, 25, 50] }
  assert.deepEqual(valuesIn(await svgOf(chart({ series: [one, one], options: { showDataLabel: true } }))), [])
  assert.deepEqual(valuesIn(await svgOf(chart({ series: [one], options: { showDataLabel: false } }))), [])
})

test('values the author wants beside the bars stay beside a short one', async () => {
  const options = { showDataLabel: true, showDataLabelOutsideBar: true }
  const svg = await svgOf(chart({ series: [{ values: [4, 25, 40] }], options }))
  assert.deepEqual(valuesIn(svg, 'ink'), ['4', '25', '40'])
})

test('the author’s size is used, and a narrow column keeps its proportions down to 160 px high', async () => {
  const sizes = async (options, width) => {
    const { width: w, height: h } = value(await layout(chart({ series: [{ values: [10, 20, 30] }], options }), width))
    return [w, h]
  }
  assert.deepEqual(await sizes({ width: 900, height: 500 }, 1088), [901, 500])
  assert.deepEqual(await sizes({ width: 900, height: 500 }, 450), [450, 249])
  assert.deepEqual(await sizes({}, 1088), [721, 340])
  assert.deepEqual(await sizes({}, 288), [288, 140])
})

test('words beside a point don’t make a chart scroll in a column of its own width', async () => {
  const view = chart({ series: [{ type: 'line', values: [10, 20, 30] }] })
  view.picture.source = view.picture.source.replace('[10, 20, 30]', '[10 "low", 20, 30]')
  const drawn = value(await layout(view, 720))
  assert.equal(drawn.width, 720)
  assert.match(drawn.picture.svg, /font-size="13"[^>]*>low</)
})

test('a series with a drawing that isn’t there is refused', () => {
  const chartOf = (series) => ({ series, names: undefined, isTurned: false, hasValuesOutside: false })
  assert.throws(() => adjustXyChart('<svg viewBox="0 0 9 9"></svg>', chartOf(['bar'])), /other series/)
  assert.throws(() => adjustXyChart('<svg viewBox="0 0 9 9"></svg>', chartOf([])), /no axis line/)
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
      return { box: { x, y, width, height }, texts }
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
  const { box, texts } = await textsOf(svg)
  for (const [i, { words, corners }] of texts.entries()) {
    // A letter is narrower than its place in the line, and by how much depends on the reader's font.
    for (const [x, y] of corners)
      assert.ok(x > -2 && y > -1 && x < box.width + 2 && y < box.height + 1, `“${words}” is cut off`)
    for (const other of texts.slice(i + 1)) assert.ok(!overlap(corners, other.corners), `“${words}” covers “${other.words}”`)
  }
  const drawn = texts.map(({ words }) => words)
  for (const name of names) assert.ok(drawn.includes(name.replaceAll('\n', '')), `“${name}” is missing`)
  return texts
}
const months = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December']
const long = 'A name of eighty characters that goes on and on until it has all of them, really.'.slice(0, 80)
const many = Array.from({ length: 60 }, (_, i) => `Week ${i + 1}`)
const nameSets = { 'six short names': months.slice(0, 6), 'twelve names': months, 'sixty names': many, 'a long name first': [long, 'B', 'C'], 'names of two lines': ['North\nEast', 'South\nWest coast', 'C', 'D', 'E', 'F', 'G', 'H\nI', 'J', 'K'] }
for (const header of ['xychart', 'xychart horizontal'])
  for (const [title, names] of Object.entries(nameSets))
    for (const width of [720, 328])
      test(`${header} at ${width} has ${title} apart and complete`, async () => {
        const series = [{ values: names.map((_, i) => (i % 5) * 10 + 10) }]
        await assertApart(await svgOf(chart({ header, names, series, options: { showDataLabel: false } }), width), names)
      })

test('every turned name ends under the middle of its bar', async () => {
  const names = ['A longer name', 'Two\nlines of words', 'Another long name', 'Short', 'One more long name', 'The last long name']
  const svg = await svgOf(chart({ names, series: [{ values: [10, 20, 30, 40, 50, 25] }], options: { showDataLabel: false } }), 328)
  const [bars] = barsIn(svg)
  const { box, texts } = await textsOf(svg)
  for (const [i, name] of names.entries()) {
    const { end } = texts.find(({ words }) => words === name.replace('\n', ''))
    const middle = bars[i].x + bars[i].width / 2 - box.x
    assert.ok(Math.abs(end[0] - middle) < 2, `“${name}” ends at ${end[0]}, and its bar is at ${middle}`)
  }
})

test('turned names make a chart higher, so the bars keep their height', async () => {
  const highest = async (names) => {
    const [bars] = barsIn(await svgOf(chart({ names, series: [{ values: [10, 20, 50] }] })))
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

/** The legend's entries: where each is, its sample and its lines of words. */
function legendOf(view, width = 720, palette = light, mode = 'light') {
  const plates = platesFor(palette, mode)
  const colorOf = (role) => ({ value: '#' + role, token: role, mode })
  const { markup, height } = seriesLegend(view.picture, colorOf, plates)(0, 100, width)
  const entries = markup.split('<g transform=').slice(1).map((entry) => ({
    at: /translate\(([\d.]+) ([\d.]+)\)/.exec(entry).slice(1).map(Number),
    sample: /<(rect|path)/.exec(entry)[1],
    color: /<(?:rect|path)[^>]*? (?:data-fill|data-stroke)="([^"]+)"/.exec(entry)[1],
    words: [...entry.matchAll(/<text[^>]*>([^<]*)</g)].map(([, words]) => words),
  }))
  return { entries, height }
}

test('the legend names each series, and counts bars and lines apart', () => {
  const values = [1, 2, 3]
  const view = chart({ series: [{ values }, { type: 'line', values, name: 'Goal' }, { values }, { type: 'line', values }] })
  assert.deepEqual(legendOf(view).entries, [
    { at: [14, 116], sample: 'rect', color: 'fill1', words: ['Bars 1'] },
    { at: [119, 116], sample: 'path', color: 'line1', words: ['Goal'] },
    { at: [210, 116], sample: 'rect', color: 'fill2', words: ['Bars 2'] },
    { at: [315, 116], sample: 'path', color: 'line2', words: ['Line 2'] },
  ])
})

test('a legend in no room at all ends, with one letter on a line', () => {
  const view = chart({ series: [{ values: [1] }, { type: 'line', values: [1], name: 'Goal' }] })
  assert.deepEqual(legendOf(view, 64).entries[1].words, ['G', 'o', 'a', 'l'])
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

test('the legend wraps to a phone, with long names on lines of their own', () => {
  const values = [1, 2, 3]
  const view = chart({ series: [{ values, name: long }, { values, name: 'Last year' }, { type: 'line', values, name: 'Goal' }] })
  const { entries, height } = legendOf(view, 328)
  assert.ok(entries[0].words.length > 1)
  assert.equal(entries[0].words.join(' '), long)
  assert.ok(entries[1].at[1] >= entries[0].at[1] + entries[0].words.length * 16)
  assert.ok(height >= entries.at(-1).at[1] - 100 + 20)
})

test('the legend and the drawing have the author’s color as it’s drawn, on Relay’s paper and a team’s', async () => {
  const range = { start: 0, end: 7, line: 1, column: 1, endColumn: 8 }
  const own = [{ name: 'plotColorPalette1', color: '#ffff00', use: 'line', range }]
  const view = chart({ own, series: [{ values: [10, 20, 30] }, { type: 'line', name: 'Goal', values: [20, 30, 40] }] })
  const scene = { ...example, ...typeExamples.xychart.scene, ...view }
  const geometry = value(await layout(view, 720))
  scene.layouts = { wide: geometry, compact: geometry }
  for (const palette of [undefined, { light: { ...light, ...team.light }, dark: { ...light, ...team.dark } }]) {
    const plates = platesFor(palette?.light ?? light, 'light')
    const { markup, legend } = pictures({ ...scene, palette }, {}, 'wide', plates, 0)
    const strokeOf = (svg) => /<path[^>]*data-stroke="own"[^>]*style="([^"]*)"/.exec(svg)?.[1]
    assert.ok(strokeOf(markup))
    assert.equal(strokeOf(legend(0, 0, 720).markup), strokeOf(markup))
    // Yellow can't be seen on light paper. On dark paper it stays.
    assert.doesNotMatch(strokeOf(markup), /--own:#ffff00/)
    assert.match(strokeOf(markup), /--own-dark:#ffff00/)
    assert.match(legend(0, 0, 720).markup, /<rect[^>]*data-fill="own"/)
  }
})

test('one series has no legend', async () => {
  const view = chart({ series: [{ name: 'Orders', values: [10, 20, 30] }] })
  const geometry = value(await layout(view, 720))
  const scene = { ...typeExamples.xychart.scene, ...view, layouts: { wide: geometry, compact: geometry } }
  const svg = drawing({ picture: pictures }, scene, {}, 'wide', 'light')
  assert.ok(svg.includes('data-node="picture"'))
  assert.ok(!svg.includes('data-legend'))
})

test('bars with the same name each have a place of their own', async () => {
  const { svg } = value(await compile('xychart\nx-axis [J, F, M, A, M, J]\nbar [1, 2, 3, 4, 5, 6]')).layouts.wide.picture
  const [bars] = barsIn(svg)
  const places = bars.map(({ x }) => x)
  assert.equal(new Set(places).size, 6)
  assert.deepEqual(places, places.toSorted((a, b) => a - b))
  assert.doesNotMatch(svg, /\u200b/)
})

test('a larger value has a longer bar when its author’s axis goes down', async () => {
  const { svg } = value(await compile('xychart\nx-axis [A, B]\ny-axis 500 --> 0\nbar [100, 400]')).layouts.wide.picture
  const [[small, large]] = barsIn(svg)
  near(large.height, 4 * small.height, 'the bar of 400')
})

for (const header of ['xychart', 'xychart horizontal'])
  for (const mode of ['wide', 'compact'])
    test(`names of points stay inside, apart, and off the ${mode} ${header}’s numbers`, async () => {
      const source = header + '\nx-axis [Q1, Q2, Q3, Q4]\ny-axis 0 --> 100\n'
        + 'line [25 "Launch in Europe", 30 "Launch in Asia", 45, 90 "The target for this year"]\n'
        + 'line [25 "The same place", 60, 50, 92 "Another end"]'
      const { svg } = value(await compile(source)).layouts[mode].picture
      const browser = await chromium.launch()
      try {
        const page = await browser.newPage()
        await page.setContent(svg.replaceAll('@', '#').replace('<svg', '<svg width="' + (mode === 'wide' ? 722 : 330) + '"'))
        const boxes = await page.locator('text').evaluateAll((texts) => texts.map((text) => {
          const { left, right, top, bottom } = text.getBoundingClientRect()
          return { words: text.textContent, left, right, top: top + 3, bottom: bottom - 3 }
        }))
        const names = boxes.filter(({ words }) => /[a-z]/.test(words))
        assert.equal(names.length, 5)
        const frame = await page.locator('svg').evaluate((element) => element.getBoundingClientRect().toJSON())
        for (const name of names) {
          assert.ok(name.left >= frame.left && name.right <= frame.right + 0.5, name.words + ' is cut off')
          const under = boxes.filter((other) => other !== name && other.left < name.right && name.left < other.right
            && other.top < name.bottom && name.top < other.bottom)
          assert.deepEqual(under.map(({ words }) => words), [], name.words + ' is on top of another')
        }
      } finally {
        await browser.close()
      }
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
        const bars = barsIn(picture.svg).flat().toSorted((a, b) => a[start] - b[start])
        assert.equal(bars.length, 60 * plots)
        for (const [i, bar] of bars.slice(1).entries())
          assert.ok(bars[i][start] + bars[i][breadth] <= bar[start] + 0.01, `bar ${i} runs into the next`)
      }
    })

test('names of two lines have room on a phone', async () => {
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
    const { layouts } = value(await compile(`${header}\nx-axis [A, B, C]\nbar [10, 20, 30]\nline [5 "Goal", 10, 15]`))
    for (const { picture } of Object.values(layouts)) await assertApart(picture.svg, ['Goal', '10', '20', '30'])
  }
})

test('the name of a point stays clear of the dot of another line', async () => {
  const { layouts } = value(await compile('xychart\nx-axis [A]\ny-axis 0 --> 100\nline [50 "Goal"]\nline [53.4]'))
  for (const { picture } of Object.values(layouts)) {
    const dots = numbers(/<circle cx="[-\d.]+" cy="([-\d.]+)"/g, picture.svg).map(([y]) => y)
    const [[name]] = numbers(/translate\([-\d.]+,([-\d.]+)\)[^>]*>Goal</g, picture.svg)
    assert.equal(dots.length, 2)
    // The letters reach 5 px up and down from their middle, and a dot 4 px from its own.
    assert.ok(dots.every((dot) => Math.abs(dot - name) >= 9), `${name} beside ${dots}`)
  }
})

test('a line with one point is a dot in its color', async () => {
  const svg = await svgOf(chart({ names: ['A'], series: [{ type: 'line', values: [25] }] }))
  assert.match(svg, /<circle [^>]*r="2" fill="none" stroke="@line1" stroke-width="4"\/>/)
  const longer = await svgOf(chart({ names: ['A', 'B'], series: [{ type: 'line', values: [25, 30] }] }))
  assert.doesNotMatch(longer, /<circle/)
})
