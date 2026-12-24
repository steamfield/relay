/** Mindmaps and timelines, from what an author writes to what a reader sees, hears and gets as a list. */
import assert from 'node:assert/strict'
import { after, before, test } from 'node:test'
import { chromium, webkit } from 'playwright-core'
import { compile } from 'relay-diagrams'
import { prepareDocument } from 'relay-diagrams/publish'
import { renderFigure, renderSvg } from 'relay-diagrams/render'
import { parse, toView } from 'relay-diagrams/source'
import { value } from './fixtures.mjs'
import { ratio, toHex } from './palettes.mjs'
import { typeExamples } from './pictures-types-fixtures.mjs'

const read = (source) => value(parse(source))
const dataOf = (source) => read(source).picture.data
const at = (source, range) => source.slice(range.start, range.end)
/** `count` lines, made from the numbers 1 and up. */
const lines = (count, line) => Array.from({ length: count }, (_, i) => line(i + 1)).join('\n')

/** The only finding, with the characters underlined in the author's source. */
function finding(source, diagnostics) {
  assert.equal(diagnostics.length, 1, JSON.stringify(diagnostics))
  const [{ code, message, repair, range }] = diagnostics
  assert.ok(message && repair)
  assert.equal(range.line, source.slice(0, range.start).split('\n').length)
  assert.equal(range.column, range.start - source.lastIndexOf('\n', range.start - 1))
  return [code, at(source, range), message, repair]
}

function refusal(source) {
  const parsed = parse(source)
  assert.equal(parsed.ok, false, source)
  return finding(source, parsed.diagnostics)
}

// What they say

for (const kind of ['mindmap', 'timeline'])
  test(`the ${kind} example gives its data and what Mermaid draws`, () => {
    const { source, view } = typeExamples[kind]
    const { title, ...rest } = value(toView(read(source)))
    const { title: heading, ...expected } = view
    assert.deepEqual(rest, expected)
    // The mindmap's fixture has no title, and `toView` gives an untitled picture the name of its type.
    if (heading) assert.equal(title, heading)
  })

test('title starts a topic in a mindmap, and only the front matter has a title', () => {
  const { title, picture } = read('---\ntitle: Our work\n---\nmindmap\n  title Hello\n    Selling')
  assert.equal(title, 'Our work')
  assert.deepEqual(picture.data.topics, [{ name: 'title Hello', depth: 0 }, { name: 'Selling', depth: 1 }])
  assert.match(picture.source, /^\s*mindmap\n  title Hello\n    Selling$/)
})

test('topics keep their words without brackets, Markdown marks and line breaks', () => {
  const source = `mindmap
  root)Our shop(
    "\`**Fast** delivery\`"
      ["\`*Every* day\`"]
    **Two** shops
    "Quoted"
    help["Answer<br>by phone"]`
  assert.deepEqual(dataOf(source), {
    kind: 'mindmap',
    topics: [
      { name: 'Our shop', depth: 0 },
      { name: 'Fast delivery', depth: 1 },
      { name: 'Every day', depth: 2 },
      { name: 'Two shops', depth: 1 },
      { name: '"Quoted"', depth: 1 },
      { name: 'Answer by phone', depth: 1 },
    ],
  })
})

for (const [what, source, sections] of [
  ['timeline XY has a period called XY', 'timeline XY', [
    { name: '', periods: [{ name: 'XY', events: [] }] },
  ]],
  ['a period above the first section is in a section without a name',
    'timeline\n  2023 : First order\n  section Growing\n  2024 : Second shop', [
      { name: '', periods: [{ name: '2023', events: ['First order'] }] },
      { name: 'Growing', periods: [{ name: '2024', events: ['Second shop'] }] },
    ]],
  ['a timeline without sections has one without a name', 'timeline\n  2023 : First order\n       : Second order\n  2024', [
    { name: '', periods: [{ name: '2023', events: ['First order', 'Second order'] }, { name: '2024', events: [] }] },
  ]],
  ['a section without periods is kept', 'timeline\n  section Planned\n  section Growing\n  2024 : Second shop', [
    { name: 'Planned', periods: [] },
    { name: 'Growing', periods: [{ name: '2024', events: ['Second shop'] }] },
  ]],
  ['two colons end one event and start the next', 'timeline\n  2023 : a :: b', [
    { name: '', periods: [{ name: '2023', events: ['a :', 'b'] }] },
  ]],
  ['line breaks and quoted Markdown go, and other marks and quotes stay',
    'timeline\n  section First<br>year\n  Early<br>2023 : One<br>shop : "`**Fast** delivery`" : **Two** shops : "Quoted"', [
      { name: 'First year', periods: [
        { name: 'Early 2023', events: ['One shop', 'Fast delivery', '**Two** shops', '"Quoted"'] },
      ] },
    ]],
])
  test(what, () => assert.deepEqual(dataOf(source), { kind: 'timeline', sections }))

test('Mermaid gets the direction of a timeline and not its title', () => {
  const { title, picture } = read('timeline TD\n  title Two years\n  2023 : First order')
  assert.equal(title, 'Two years')
  assert.equal(picture.source.trim().replace(/\s+/g, ' '), 'timeline TD 2023 : First order')
})

// What an author hears

const secondTopic = (name) => [
  'E_SYNTAX', name, `A mindmap has one topic in the middle, and “${name}” is a second one.`, 'Indent it under the first.',
]
const noPeriods = [
  'E_UNSUPPORTED', 'timeline', 'This timeline has no periods.', 'Add a line such as 2027 : First order.',
]
for (const [what, source, expected] of [
  ['a second topic at the same indent', 'mindmap\n  A\n  B', secondTopic('B')],
  ['a second topic further left', 'mindmap\n    A\n      B\n  C', secondTopic('C')],
  // Mermaid counts a tab as one blank, so this topic isn't further in than the first.
  ['a tab that looks like an indent', 'mindmap\n    A\n\t\tB', secondTopic('B')],
  ['a mindmap in the wrong capitals', 'Mindmap\n  A', [
    'E_SYNTAX', 'Mindmap', 'Expected mindmap.', 'Write mindmap in small letters.',
  ]],
  ['a command above a mindmap', '%%@relay 1\nmindmap\n  A', [
    'E_SYNTAX', '%%@relay 1', 'Command before the chart.', 'Put Relay commands after mindmap.',
  ]],
  ['a timeline with nothing in it', 'timeline', noPeriods],
  ['a timeline with only a title', 'timeline\n  title Two years', noPeriods],
  ['a timeline with only a section', 'timeline\n  section First year', noPeriods],
  ['a timeline in the wrong capitals', 'Timeline\n  2023 : First order', [
    'E_SYNTAX', 'Timeline', 'Expected timeline.', 'Write timeline in small letters.',
  ]],
  ['a command above a timeline', '%%@relay 1\ntimeline\n  2023 : First order', [
    'E_SYNTAX', '%%@relay 1', 'Command before the chart.', 'Put Relay commands after timeline.',
  ]],
])
  test(`${what} is refused at its place`, () => assert.deepEqual(refusal(source), expected))

// The plan doesn't settle whether this is E_SYNTAX or E_UNSUPPORTED.
for (const [where, source] of [
  ['at the end of the text', 'mindmap'],
  ['above Relay’s commands', 'mindmap\n%%@relay 1\n%%@view work\n'],
])
  test('a mindmap without topics is refused at its header, ' + where, () => {
    assert.deepEqual(refusal(source).slice(1), [
      'mindmap', 'This mindmap has no topics.', 'Add a topic below it, such as Our shop.',
    ])
  })

for (const [what, source, token, message] of [
  ['an event above every period', 'timeline\n  : First order', ': First order',
    'An event needs a time period before it: write it as `<period> : <event>`, e.g. `2002 : LinkedIn`.'],
  ['an icon above every topic', 'mindmap\n  ::icon(fa fa-book)\n  A', '::icon(fa fa-book)',
    'An `::icon(…)` line decorates the node before it, and there is none here. Write it on the line after its node.'],
  ['a bracket that is never closed', 'mindmap\n  A\n    shop[Selling', '[',
    'Unclosed shape: the `[` has no closing `]`. Add `]` after its text.'],
])
  test(`${what} gets Mermaid’s own sentence`, () => {
    assert.deepEqual(refusal(source).slice(0, 3), ['E_SYNTAX', token, message])
  })

const icons = `mindmap
  Our shop
    Selling
    ::icon(fa fa-book)
    :::busy
    Packing`

test('an icon warns at the header, and neither it nor a class reaches the drawing', async () => {
  const { picture, warnings } = read(icons)
  assert.deepEqual(finding(icons, warnings), [
    'W_IGNORED', 'mindmap', 'Relay ignores icons in a mindmap.', 'Remove it, or keep it for Mermaid.',
  ])
  assert.deepEqual(picture.data.topics, [
    { name: 'Our shop', depth: 0 }, { name: 'Selling', depth: 1 }, { name: 'Packing', depth: 1 },
  ])
  assert.equal(picture.source.trim().replace(/\s+/g, ' '), 'mindmap Our shop Selling Packing')
  const { layouts } = value(await compile(icons))
  for (const { picture: { svg } } of Object.values(layouts)) {
    assert.match(svg, />Selling</)
    assert.doesNotMatch(svg, /fa-book|busy/)
  }
})

test('a class on a topic isn’t reported', () => {
  assert.deepEqual(read('mindmap\n  Our shop\n    Selling\n    :::busy').warnings, [])
})

test('math in an event warns at the header', () => {
  const source = 'timeline\n  2023 : $$x^2$$ orders'
  assert.deepEqual(finding(source, read(source).warnings), [
    'W_IGNORED', 'timeline', 'Relay ignores math in a timeline.', 'Remove it, or keep it for Mermaid.',
  ])
})

/** One topic in the middle, and branches of one topic with three under it. */
const mindmapOf = (topics) =>
  'mindmap\n  Topic 1\n' + lines(topics - 1, (n) => (n % 4 === 1 ? '    ' : '      ') + `Topic ${n + 1}`)
const sectionsOf = (count) => 'timeline\n' + lines(count, (n) => `section Section ${n}\nPeriod ${n}`)
/** The periods are in three sections, so the limit has to count them together. */
const periodsOf = (count) =>
  'timeline\n' + lines(count, (n) => (n % 15 === 1 ? `section Section ${n}\n` : '') + `Period ${n}`)
/** Up to four events in each period. */
const eventsOf = (count) =>
  'timeline\n' + lines(count, (n) => (n % 4 === 1 ? `Period ${(n + 3) / 4}\n` : '') + ` : Event ${n}`)

for (const [things, most, sourceOf, last] of [
  ['topics', 60, mindmapOf, 'Topic 61'],
  ['sections', 20, sectionsOf, 'Section 21'],
  ['periods', 40, periodsOf, 'Period 41'],
  ['events', 120, eventsOf, 'Event 121'],
])
  test(`${most} ${things} fit, and one more is refused where it’s written`, () => {
    assert.deepEqual(read(sourceOf(most)).warnings, [])
    const [code, token, message, repair] = refusal(sourceOf(most + 1))
    assert.deepEqual([code, message, repair], [
      'E_LIMIT', `A diagram can have up to ${most} ${things}.`, 'Split the diagram.',
    ])
    // The plan leaves open whether the word or the colon in front of the name is underlined too.
    assert.match(token, new RegExp(`^(?:section |: )?${last}$`))
  })

for (const [what, sourceOf] of [
  ['topic', (name) => `mindmap\n  Our shop\n    ${name}`],
  ['section', (name) => `timeline\n  section ${name}\n  2023 : First order`],
  ['period', (name) => `timeline\n  ${name} : First order`],
  ['event', (name) => `timeline\n  2023 : ${name}`],
])
  test(`a ${what} can have 80 characters and not 81`, () => {
    const longest = 'x'.repeat(80)
    assert.ok(JSON.stringify(dataOf(sourceOf(longest))).includes(`"${longest}"`))
    const [code, token] = refusal(sourceOf(longest + 'x'))
    assert.equal(code, 'E_LIMIT')
    assert.ok(token.includes(longest + 'x'), token)
  })

// What a reader sees

const engines = { chromium, webkit }
const browsers = {}
before(() => Promise.all(Object.entries(engines).map(async ([name, engine]) => {
  browsers[name] = await engine.launch()
})))
after(() => Promise.all(Object.values(browsers).map((browser) => browser.close())))

/**
 * Opens a drawing and measures it as it's shown, in pixels. A word's `box` is the smallest filled shape its middle is
 * on, and `baselines` are those of its lines. The line that carries the arrow of time is solid, and the others dashed.
 */
async function look(t, scene, { layout = 'wide', theme = 'light', engine = 'chromium' } = {}) {
  const page = await browsers[engine].newPage()
  t.after(() => page.close())
  await page.setContent('<style>body{margin:0}svg{display:block}</style>' + value(renderSvg(scene, { layout, theme })))
  return page.evaluate(() => {
    const drawing = document.querySelector('[data-node="picture"]')
    const all = (names) => [...drawing.querySelectorAll(names)]
    const isPainted = (color) => color !== 'none' && !/, 0\)$/.test(color)
    const place = (element) => {
      const { left, top, right, bottom } = element.getBoundingClientRect()
      return { left, top, right, bottom, x: (left + right) / 2, y: (top + bottom) / 2 }
    }
    /** An outline is half outside its shape, so a shape is measured without it. */
    const shapeOf = (element) => {
      const { x, y, width, height } = element.getBBox()
      const matrix = element.getScreenCTM()
      const [start, end] = [new DOMPoint(x, y), new DOMPoint(x + width, y + height)].map((p) => p.matrixTransform(matrix))
      return {
        left: start.x, top: start.y, right: end.x, bottom: end.y, x: (start.x + end.x) / 2, y: (start.y + end.y) / 2,
        name: element.localName, corner: Number(element.getAttribute('rx')), fill: getComputedStyle(element).fill,
      }
    }
    const isArrowhead = ({ left, right, top, bottom }) => Math.max(right - left, bottom - top) < 15
    const filled = all('rect, path, circle, polygon').filter((shape) => isPainted(getComputedStyle(shape).fill)).map(shapeOf)
    const boxes = filled.filter((shape) => !isArrowhead(shape))
    const area = ({ left, right, top, bottom }) => (right - left) * (bottom - top)
    const texts = all('text').filter((text) => text.textContent.trim()).map((text) => {
      const matrix = text.getScreenCTM()
      const { fill, fontSize } = getComputedStyle(text)
      const placed = [text, ...text.querySelectorAll('tspan')].filter((line) => line.hasAttribute('y'))
      const words = place(text)
      const [box] = boxes
        .filter(({ left, right, top, bottom }) => left < words.x && words.x < right && top < words.y && words.y < bottom)
        .sort((a, b) => area(a) - area(b))
      return {
        ...words, box, fill, size: parseFloat(fontSize) * matrix.a, name: text.textContent.replace(/\s/g, ''),
        baselines: placed.map((line) => Number(line.getAttribute('y')) * matrix.d + matrix.f),
      }
    })
    const lines = all('line').map((line) => {
      const [x1, y1, x2, y2] = ['x1', 'y1', 'x2', 'y2'].map((name) => Number(line.getAttribute(name)))
      const matrix = line.getScreenCTM()
      const [start, end] = [new DOMPoint(x1, y1), new DOMPoint(x2, y2)].map((p) => p.matrixTransform(matrix))
      const dashed = getComputedStyle(line).strokeDasharray !== 'none'
      return { start: { x: start.x, y: start.y }, end: { x: end.x, y: end.y }, dashed }
    })
    const branches = all('path')
      .filter((path) => !isPainted(getComputedStyle(path).fill))
      .map((path) => getComputedStyle(path).strokeWidth)
    const { width, height } = document.querySelector('svg').getBoundingClientRect()
    return { width, height, texts, lines, branches, arrowheads: filled.filter(isArrowhead).length }
  })
}

const near = (actual, expected, room, what) =>
  assert.ok(Math.abs(actual - expected) <= room, `${what}: ${actual} instead of ${expected}`)
const withoutBlanks = (names) => names.map((name) => name.replace(/\s/g, ''))
const isReadable = ({ texts }) => {
  assert.ok(texts.length)
  for (const { name, size } of texts) assert.ok(size >= 12, `${name} is ${size} px`)
}
/** The place of each of these names, which are there once. */
const placesOf = ({ texts }, names) => withoutBlanks(names).map((name) => {
  const found = texts.filter((text) => text.name === name)
  assert.equal(found.length, 1, name)
  return found[0]
})

const topicNames = typeExamples.mindmap.view.picture.data.topics.map(({ name }) => name)

test('a mindmap fits an article, with branches of 2 px', async (t) => {
  const drawn = await look(t, value(await compile(typeExamples.mindmap.source)))
  isReadable(drawn)
  assert.ok(drawn.width <= 1088)
  assert.deepEqual(drawn.texts.map(({ name }) => name).sort(), withoutBlanks(topicNames).sort())
  assert.deepEqual(drawn.branches, Array(12).fill('2px'))
})

test('a mindmap scrolls on a phone, with text of 13 px and branches of 2 px', async (t) => {
  const drawn = await look(t, value(await compile(typeExamples.mindmap.source)), { layout: 'compact' })
  assert.ok(drawn.width > 328)
  assert.deepEqual(drawn.texts.map(({ size }) => Math.round(size)), Array(13).fill(13))
  assert.deepEqual(drawn.texts.map(({ name }) => name).sort(), withoutBlanks(topicNames).sort())
  assert.deepEqual(drawn.branches, Array(12).fill('2px'))
})

for (const layout of ['wide', 'compact'])
  test(`all 60 topics can be read in the ${layout} drawing`, async (t) => {
    const drawn = await look(t, value(await compile(mindmapOf(60))), { layout })
    isReadable(drawn)
    placesOf(drawn, Array.from({ length: 60 }, (_, i) => `Topic ${i + 1}`))
    assert.deepEqual(drawn.branches, Array(59).fill('2px'))
  })

const plainTimeline = (periods, header = 'timeline') => `${header}\n` + lines(periods, (n) => `Period ${n} : Event ${n}`)
const periodNames = (count) => Array.from({ length: count }, (_, i) => `Period ${i + 1}`)

/** Whether each period is to the right of the last one, or below it. */
function directionOf(places) {
  const follow = (axis) => places.slice(1).every((place, i) => place[axis] > places[i][axis] + 20)
  const line = (axis) => places.every((place) => Math.abs(place[axis] - places[0][axis]) < 2)
  if (follow('x') && line('y')) return 'across'
  if (follow('y') && line('x')) return 'down'
}

for (const [what, source, count, layout, direction] of [
  ['six periods go across', plainTimeline(6), 6, 'wide', 'across'],
  ['the seventh period sends a timeline down', plainTimeline(7), 7, 'wide', 'down'],
  ['TD sends three periods down', plainTimeline(3, 'timeline TD'), 3, 'wide', 'down'],
  ['three periods go down on a phone', plainTimeline(3), 3, 'compact', 'down'],
])
  test(what, async (t) => {
    const drawn = await look(t, value(await compile(source)), { layout })
    assert.equal(directionOf(placesOf(drawn, periodNames(count))), direction)
    isReadable(drawn)
    assert.ok(drawn.width <= (layout === 'wide' ? 1088 : 328), `${drawn.width} px`)
  })

for (const layout of ['wide', 'compact'])
  test(`words are in the middle of boxes with four round corners in the ${layout} timeline`, async (t) => {
    const drawn = await look(t, value(await compile(typeExamples.timeline.source)), { layout })
    // Two sections, four periods and six events, and one of them has two lines.
    assert.equal(drawn.texts.length, 12)
    assert.deepEqual(drawn.texts.filter(({ baselines }) => baselines.length > 1).map(({ name }) => name),
      ['Deliverybybikethesameday'])
    for (const { name, box, x, size, baselines } of drawn.texts) {
      assert.ok(box, name + ' has no box')
      assert.equal(box.name, 'rect', name)
      assert.equal(box.corner, 5, name)
      near(x, box.x, 1, name + ' across')
      // Half the height of a letter is about 0.35 of its size.
      near((baselines[0] + baselines.at(-1)) / 2 - 0.35 * size, box.y, 0.5, name + ' down')
    }
  })

test('across, each dashed line ends at the last event and only time has an arrow', async (t) => {
  const drawn = await look(t, value(await compile(typeExamples.timeline.source)))
  const last = placesOf(drawn, ['Orders by phone', 'The website opens', 'Delivery by bike the same day', '1,000 orders a month'])
  const dashed = drawn.lines.filter((line) => line.dashed).sort((a, b) => a.end.x - b.end.x)
  assert.equal(dashed.length, 4)
  for (const [i, { end }] of dashed.entries()) {
    near(end.x, last[i].box.x, 1, last[i].name + ' across')
    near(end.y, last[i].box.top, 1, last[i].name + ' down')
  }
  assert.equal(drawn.lines.length, 5)
  assert.equal(drawn.arrowheads, 1)
})

test('a period without events has no dashed line', async (t) => {
  const drawn = await look(t, value(await compile('timeline\n  2023\n  2024 : Second shop')))
  const [event] = placesOf(drawn, ['Second shop'])
  const dashed = drawn.lines.filter((line) => line.dashed)
  assert.equal(dashed.length, 1)
  near(dashed[0].end.x, event.box.x, 1, 'the line to the only event')
  assert.equal(drawn.arrowheads, 1)
})

test('down, every event keeps its dashed line and arrow', async (t) => {
  const drawn = await look(t, value(await compile(typeExamples.timeline.source)), { layout: 'compact' })
  assert.equal(drawn.lines.filter((line) => line.dashed).length, 6)
  assert.equal(drawn.arrowheads, 7)
})

test('across, the drawing starts 10 px before its first box', async (t) => {
  const drawn = await look(t, value(await compile(plainTimeline(3))))
  // Three periods aren't scaled.
  assert.ok(drawn.texts.some(({ size }) => size === 15))
  near(Math.min(...drawn.texts.map(({ box }) => box.left)), 10, 0.5, 'the first box')
  const [time] = drawn.lines.filter((line) => !line.dashed)
  assert.ok(time.start.x >= 0 && time.start.x <= 10.5, `time starts at ${time.start.x}`)
})

const wide = ['WMWMWM', 'WMWMWM WMWMWM WMWMWM WMWMWM', '東京の新しい店', '東京の新しい店と自転車の配達と電話の注文']
const wideWords = {
  mindmap: [`mindmap\n  ${wide[0]}\n` + lines(4, (n) => `    ${wide[n - 1]}\n      ${wide[4 - n]}`), 9],
  timeline: ['timeline\n' + lines(4, (n) => `section ${wide[n - 1]}\n${wide[n - 1]} : ${wide[4 - n]}`), 12],
}
for (const engine of Object.keys(engines))
  for (const [kind, [source, count]] of Object.entries(wideWords))
    for (const layout of ['wide', 'compact'])
      test(`wide letters and Japanese stay in their boxes in the ${layout} ${kind} in ${engine}`, async (t) => {
        const { texts } = await look(t, value(await compile(source)), { layout, engine })
        assert.equal(texts.length, count)
        for (const { name, box, left, right, top, bottom } of texts) {
          assert.ok(box, name + ' has no box')
          const over = Math.max(box.left - left, right - box.right, box.top - top, bottom - box.bottom)
          assert.ok(over <= 0, `${name} is ${over} px outside`)
        }
      })

// What they say in words

/** Each line of a list with the lines under it, as a reader finds them on a page. */
async function listOf(t, source) {
  const page = await browsers.chromium.newPage({ javaScriptEnabled: false })
  t.after(() => page.close())
  await page.setContent(value(renderFigure(value(await compile(source)), { instanceId: 'words' })))
  const details = page.locator('figcaption details.relay-numbers')
  assert.equal(await details.locator('summary').innerText(), 'See it as a list')
  assert.equal(await details.evaluate((element) => element.open), false)
  await details.locator('summary').click()
  assert.ok(await details.getByRole('listitem').first().isVisible())
  return details.evaluate((element) => {
    const read = (list) => [...list.children].map((item) => {
      const inside = item.querySelector(':scope > ul, :scope > ol')
      const words = [...item.childNodes].filter((node) => node !== inside).map((node) => node.textContent).join('').trim()
      return inside ? [words, read(inside)] : words
    })
    return read(element.querySelector('ul, ol'))
  })
}

/** What a screen reader says after the title of the drawing. */
async function spoken(t, source) {
  const page = await browsers.chromium.newPage({ javaScriptEnabled: false })
  t.after(() => page.close())
  await page.setContent(value(renderSvg(value(await compile(source)))))
  return page.locator('svg > desc').textContent()
}

test('a mindmap is a list of its topics, each under the one it belongs to', async (t) => {
  assert.deepEqual(await listOf(t, typeExamples.mindmap.source), [
    ['Our shop', [
      ['Selling', ['Website', 'Two shops in town']],
      ['Packing', ['Check the stock', 'Pack within a day']],
      ['Delivery', ['Bikes in the city', 'Post for everywhere else']],
      ['Help', ['Returns within 30 days', 'Answer by phone']],
    ]],
  ])
})

test('a timeline is a list of its periods, under their sections and with their events', async (t) => {
  assert.deepEqual(await listOf(t, typeExamples.timeline.source), [
    ['First year', [
      ['2023 spring', ['One shop in town', 'Orders by phone']],
      ['2023 autumn', ['The website opens']],
    ]],
    ['Growing', [
      ['2024 spring', ['Delivery by bike the same day']],
      ['2024 autumn', ['A second shop', '1,000 orders a month']],
    ]],
  ])
})

test('periods without a section are at the outer level of the list', async (t) => {
  const source = 'timeline\n  2023 : First order\n  2024\n  section Growing\n  2025 : Second shop'
  assert.deepEqual(await listOf(t, source), [
    ['2023', ['First order']],
    '2024',
    ['Growing', [['2025', ['Second shop']]]],
  ])
})

for (const [kind, sentences] of [
  ['mindmap', 'What the shop does every day. Our shop. Selling: Website, Two shops in town. ' +
    'Packing: Check the stock, Pack within a day. Delivery: Bikes in the city, Post for everywhere else. ' +
    'Help: Returns within 30 days, Answer by phone.'],
  ['timeline', 'Two years from one shop to two. First year. 2023 spring: One shop in town, Orders by phone. ' +
    '2023 autumn: The website opens. Growing. 2024 spring: Delivery by bike the same day. ' +
    '2024 autumn: A second shop, 1,000 orders a month.'],
])
  test(`a screen reader hears the ${kind} in sentences`, async (t) => {
    assert.equal(await spoken(t, typeExamples[kind].source), sentences)
  })

// An author's colors

const navy = '#0f3d5c'
/** Where `cScale1` is drawn, and a neighbor that keeps Relay's color. */
const colored = {
  mindmap: { own: ['Selling', 'Website', 'Two shops in town'], other: 'Packing', fills: { light: '#8fdfe6', dark: '#1d6b74' } },
  timeline: { own: ['Growing', '2024 spring', 'A second shop'], other: 'First year', fills: { light: '#8b9dff', dark: '#4d59b8' } },
}

for (const [kind, { own, other, fills }] of Object.entries(colored))
  for (const [what, label, isKept] of [
    ['keeps text that can be read', '#ffe9a8', true],
    ['changes text that can’t be read and warns for both modes', '#123456', false],
    ['gets text that can be read when its author gives none', undefined, false],
  ])
    test(`an author’s cScale1 in a ${kind} ${what}`, async (t) => {
      const settings = `---\nconfig:\n  themeVariables:\n    cScale1: "${navy}"\n` +
        (label ? `    cScaleLabel1: "${label}"\n` : '') + '---\n'
      const markdown = '```mermaid\n' + settings + typeExamples[kind].source + '```\n'
      const { roots, diagnostics } = value(await prepareDocument(markdown))
      const isWarned = !!label && !isKept
      assert.deepEqual(diagnostics.map(({ code, range }) => [code, at(markdown, range)]),
        isWarned ? [['W_CONTRAST', `"${label}"`], ['W_CONTRAST', `"${label}"`]] : [])
      assert.deepEqual(diagnostics.map(({ message }) => /\b(?:light|dark)\b/.exec(message)[0]).sort(),
        isWarned ? ['dark', 'light'] : [])
      const [{ scene }] = roots[0].views
      for (const theme of ['light', 'dark']) {
        const drawn = await look(t, scene, { theme })
        for (const { name, box, fill } of placesOf(drawn, own)) {
          assert.equal(toHex(box.fill), navy, name)
          if (isKept) assert.equal(toHex(fill), label, name)
          assert.ok(ratio(toHex(fill), navy) >= 4.5, `${name} in ${toHex(fill)}`)
        }
        const [neighbor] = placesOf(drawn, [other])
        assert.equal(toHex(neighbor.box.fill), fills[theme])
      }
    })
