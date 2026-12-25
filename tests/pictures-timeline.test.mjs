/** Timelines, from source to drawing and spoken description. */
import assert from 'node:assert/strict'
import { after, before, test } from 'node:test'
import { chromium, webkit } from 'playwright-core'
import { compile } from '@steamfield/relay'
import { prepareDocument } from '@steamfield/relay/publish'
import { renderFigure, renderSvg } from '@steamfield/relay/render'
import { parse, toView } from '@steamfield/relay/source'
import { value } from './fixtures.mjs'
import { ratio, toHex } from './palettes.mjs'
import { typeExamples, listOf, look, spoken } from './pictures-types-fixtures.mjs'
import { finding, refusal } from './source-findings.mjs'

const read = (source) => value(parse(source))
const dataOf = (source) => read(source).picture.data
const at = (source, range) => source.slice(range.start, range.end)
/** `count` lines, made from the numbers 1 and up. */
const lines = (count, line) => Array.from({ length: count }, (_, i) => line(i + 1)).join('\n')

// What they say

test(`the timeline example gives its data and what Mermaid draws`, () => {
  const { source, view } = typeExamples.timeline
  const { title, ...rest } = value(toView(read(source)))
  const { title: heading, ...expected } = view
  assert.deepEqual(rest, expected)
  // The mindmap's fixture has no title, and `toView` gives an untitled picture the name of its type.
  if (heading) assert.equal(title, heading)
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

const noPeriods = [
  'E_UNSUPPORTED', 'timeline', 'This timeline has no periods.', 'Add a line such as 2027 : First order.',
]
for (const [what, source, expected] of [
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

for (const [what, source, token, message] of [
  ['an event above every period', 'timeline\n  : First order', ': First order',
    'An event needs a time period before it: write it as `<period> : <event>`, e.g. `2002 : LinkedIn`.'],
])
  test(`${what} gets Mermaid’s own sentence`, () => {
    assert.deepEqual(refusal(source).slice(0, 3), ['E_SYNTAX', token, message])
  })

test('math in an event warns at the header', () => {
  const source = 'timeline\n  2023 : $$x^2$$ orders'
  assert.deepEqual(finding(source, read(source).warnings), [
    'W_IGNORED', 'timeline', 'Relay ignores math in a timeline.', 'Remove it, or keep it for Mermaid.',
  ])
})

const sectionsOf = (count) => 'timeline\n' + lines(count, (n) => `section Section ${n}\nPeriod ${n}`)
/** The periods are in three sections, so the limit has to count them together. */
const periodsOf = (count) =>
  'timeline\n' + lines(count, (n) => (n % 15 === 1 ? `section Section ${n}\n` : '') + `Period ${n}`)
/** Up to four events in each period. */
const eventsOf = (count) =>
  'timeline\n' + lines(count, (n) => (n % 4 === 1 ? `Period ${(n + 3) / 4}\n` : '') + ` : Event ${n}`)

for (const [things, most, sourceOf, last] of [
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
    const drawn = await look(browsers, t, value(await compile(source)), { layout })
    assert.equal(directionOf(placesOf(drawn, periodNames(count))), direction)
    isReadable(drawn)
    assert.ok(drawn.width <= (layout === 'wide' ? 1088 : 328), `${drawn.width} px`)
  })

for (const layout of ['wide', 'compact'])
  test(`words are in the middle of boxes with four round corners in the ${layout} timeline`, async (t) => {
    const drawn = await look(browsers, t, value(await compile(typeExamples.timeline.source)), { layout })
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
  const drawn = await look(browsers, t, value(await compile(typeExamples.timeline.source)))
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
  const drawn = await look(browsers, t, value(await compile('timeline\n  2023\n  2024 : Second shop')))
  const [event] = placesOf(drawn, ['Second shop'])
  const dashed = drawn.lines.filter((line) => line.dashed)
  assert.equal(dashed.length, 1)
  near(dashed[0].end.x, event.box.x, 1, 'the line to the only event')
  assert.equal(drawn.arrowheads, 1)
})

test('down, every event keeps its dashed line and arrow', async (t) => {
  const drawn = await look(browsers, t, value(await compile(typeExamples.timeline.source)), { layout: 'compact' })
  assert.equal(drawn.lines.filter((line) => line.dashed).length, 6)
  assert.equal(drawn.arrowheads, 7)
})

test('across, the drawing starts 10 px before its first box', async (t) => {
  const drawn = await look(browsers, t, value(await compile(plainTimeline(3))))
  // Three periods aren't scaled.
  assert.ok(drawn.texts.some(({ size }) => size === 15))
  near(Math.min(...drawn.texts.map(({ box }) => box.left)), 10, 0.5, 'the first box')
  const [time] = drawn.lines.filter((line) => !line.dashed)
  assert.ok(time.start.x >= 0 && time.start.x <= 10.5, `time starts at ${time.start.x}`)
})

const wide = ['WMWMWM', 'WMWMWM WMWMWM WMWMWM WMWMWM', '東京の新しい店', '東京の新しい店と自転車の配達と電話の注文']
const wideWords = {
  timeline: ['timeline\n' + lines(4, (n) => `section ${wide[n - 1]}\n${wide[n - 1]} : ${wide[4 - n]}`), 12],
}
for (const engine of Object.keys(engines))
  for (const [kind, [source, count]] of Object.entries(wideWords))
    for (const layout of ['wide', 'compact'])
      test(`wide letters and Japanese stay in their boxes in the ${layout} ${kind} in ${engine}`, async (t) => {
        const { texts } = await look(browsers, t, value(await compile(source)), { layout, engine })
        assert.equal(texts.length, count)
        for (const { name, box, left, right, top, bottom } of texts) {
          assert.ok(box, name + ' has no box')
          const over = Math.max(box.left - left, right - box.right, box.top - top, bottom - box.bottom)
          assert.ok(over <= 0, `${name} is ${over} px outside`)
        }
      })

// What they say in words

test('a timeline is a list of its periods, under their sections and with their events', async (t) => {
  assert.deepEqual(await listOf(browsers, t, typeExamples.timeline.source), [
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
  assert.deepEqual(await listOf(browsers, t, source), [
    ['2023', ['First order']],
    '2024',
    ['Growing', [['2025', ['Second shop']]]],
  ])
})

for (const [kind, sentences] of [
  ['timeline', 'Two years from one shop to two. First year. 2023 spring: One shop in town, Orders by phone. ' +
    '2023 autumn: The website opens. Growing. 2024 spring: Delivery by bike the same day. ' +
    '2024 autumn: A second shop, 1,000 orders a month.'],
])
  test(`a screen reader hears the ${kind} in sentences`, async (t) => {
    assert.equal(await spoken(browsers, t, typeExamples[kind].source), sentences)
  })

// An author's colors

const navy = '#0f3d5c'
/** Where `cScale1` is drawn, and a neighbor that keeps Relay's color. */
const colored = {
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
        const drawn = await look(browsers, t, scene, { theme })
        for (const { name, box, fill } of placesOf(drawn, own)) {
          assert.equal(toHex(box.fill), navy, name)
          if (isKept) assert.equal(toHex(fill), label, name)
          assert.ok(ratio(toHex(fill), navy) >= 4.5, `${name} in ${toHex(fill)}`)
        }
        const [neighbor] = placesOf(drawn, [other])
        assert.equal(toHex(neighbor.box.fill), fills[theme])
      }
    })

const draw = async (source) => value(await compile(source))
const figure = (scene) => value(renderFigure(scene, { instanceId: 'example' }))
const rows = (n, text) => Array.from({ length: n }, (_, i) => text + i).join('\n')

test('timeline keeps the fixture’s labels and source positions', () => {
  const { source, view } = typeExamples.timeline
  assert.deepEqual(read(source).picture, view.picture)
})

test('a period above the first section stands alone, even beside the header', () => {
  const source = 'timeline XY\n section Empty\n section Now\n "Jan" : a :: b\n : **x** : "`**y**`"'
  assert.deepEqual(read(source).picture.data.sections, [
    { name: '', periods: [{ name: 'XY', events: [] }] },
    { name: 'Empty', periods: [] },
    { name: 'Now', periods: [{ name: '"Jan"', events: ['a :', 'b', '**x**', 'y'] }] },
  ])
})

for (const [what, source, code, token, message] of [
  ['a title alone', 'timeline\n title Year', 'E_UNSUPPORTED', 'timeline', 'This timeline has no periods.'],
  ['an event before a period', 'timeline\n : First', 'E_SYNTAX', ': First',
    'An event needs a time period before it: write it as `<period> : <event>`, e.g. `2002 : LinkedIn`.'],
  ['an overlong event', 'timeline\n Day : ' + 'x'.repeat(81), 'E_LIMIT', 'x'.repeat(81)],
])
  test('points at ' + what, () => {
    const { diagnostics } = parse(source)
    assert.deepEqual(diagnostics.map((d) => [d.code, source.slice(d.range.start, d.range.end)]), [[code, token]])
    if (message) assert.equal(diagnostics[0].message, message)
  })

for (const [what, source, next] of [
  ['sections', 'timeline\n' + rows(20, 'section Part ') + '\nNow', 'section More'],
  ['periods', 'timeline\nsection A\nOne\nsection B\nTwo\nsection C\n' + rows(38, 'Day '), 'Last'],
  ['events', 'timeline\nOne : Start\nTwo\n' + rows(119, ': Order '), ': Last'],
])
  test('accepts the limit and points to the first excess item across all ' + what, async () => {
    await draw(source)
    const over = source + '\n ' + next
    const { diagnostics } = parse(over)
    assert.deepEqual(diagnostics.map(({ code, range }) => [code, over.slice(range.start, range.end)]),
      [['E_LIMIT', next]])
  })

test('LR stays in the header when the phone turns time downward', async () => {
  const { picture, layouts } = await draw('timeline LR\n Jan : First')
  assert.equal(layouts.compact.width, 328)
  assert.match(layouts.compact.picture.svg, /viewBox="40 8 610 /)
  assert.equal(picture.source, 'timeline LR\n Jan : First')
  assert.deepEqual(picture.data.sections, [{ name: '', periods: [{ name: 'Jan', events: ['First'] }] }])
  assert.deepEqual([...layouts.compact.picture.svg.matchAll(/>([^<]+)<\/text>/g)].map((m) => m[1]),
    ['Jan', 'First'])
})

for (const [direction, count, width] of [['LR', 6, 1088], ['LR', 7, 250], ['TD', 6, 250]])
  test(`${direction} with ${count} periods and no events reads ${width === 250 ? 'down' : 'across'}`, async () => {
    const { wide, compact } = (await draw('timeline ' + direction + '\n' + rows(count, 'Day '))).layouts
    assert.deepEqual([wide.width, compact.width], [width, 250])
    assert.match(compact.picture.svg, /font-size="24"/)
  })

const twoLines = 'timeline\n Jan : X<br>Y : Last\n Feb'
test('both baselines straddle the center of the rounded event box', async () => {
  const { svg } = (await draw(twoLines)).layouts.wide.picture
  assert.match(svg, /<rect x="50" y="250" width="190" height="63.3" rx="5"/)
  assert.match(svg, /y="278.275">X<\/tspan><tspan x="145" y="295.525">Y/)
})

test('only time has an arrow across and the only dashed line ends at the last event', async () => {
  const { wide, compact } = (await draw(twoLines)).layouts
  assert.equal(wide.picture.svg.match(/<path /g).length, 1)
  assert.match(wide.picture.svg, /<line x1="40" y1="166.05" x2="440" y2="166.05"[^>]*\/><path /)
  assert.equal(wide.picture.svg.match(/stroke-dasharray=/g).length, 1)
  assert.match(wide.picture.svg, /<line x1="145" y1="116.05" x2="145" y2="323.3"/)
  assert.equal(compact.picture.svg.match(/<path /g).length, 3)
})

for (const [kind, source, list, spoken] of [
  ['timeline', 'timeline\n Before\n section Year<br>one\n Jan<br>1 : Web<br>orders : Stores',
    '<li>Before</li><li>Year one<ul><li>Jan 1<ul><li>Web orders</li><li>Stores</li></ul></li></ul></li>',
    'Before. Year one. Jan 1: Web orders, Stores.'],
])
  test(kind + ' gives the same groups in the disclosure and the spoken description', async () => {
    const scene = await draw(source)
    assert.ok(figure(scene).includes('<summary>See it as a list</summary><div><ul>' + list + '</ul></div>'))
    assert.ok(value(renderSvg(scene)).includes('<desc id="relay-desc">' + spoken + '</desc>'))
  })

test('a timeline too long to go across reads down a wide page in the same text size as a short one', async () => {
  const drawn = async (periods) => (await draw('timeline\n' + rows(periods, ' Period '))).layouts.wide
  const [short, long] = [await drawn(3), await drawn(9)]
  assert.ok(long.height > long.width)
  const sizeOf = ({ picture }) => /<svg [^>]*font-size="([\d.]+)"/.exec(picture.svg)[1]
  assert.equal(sizeOf(long), sizeOf(short))
})

test('timeline keeps readable author text and replaces unreadable text', async () => {
  const source = 'timeline\n Before\n Now : Leaf'
  for (const [color, expected] of [['#eeeeee', '#eeeeee'], ['#111111', '#ffffff']]) {
    const config = `---\nconfig:\n  themeVariables:\n    cScale1: "#000000"\n    cScaleLabel1: "${color}"\n---\n`
    const svg = value(renderSvg(await draw(config + source)))
    assert.ok(svg.includes('fill="#000000"'))
    assert.equal(/<text [^>]* fill="([^"]+)"[^>]*>Leaf</.exec(svg)[1], expected)
  }
})

for (const engine of [chromium, webkit])
  test('long words and Japanese stay inside their boxes in ' + engine.name(), async (t) => {
    const page = await browsers[engine.name()].newPage()
    t.after(() => page.close())
    const wide = 'WMWMWM'.repeat(13)
    const japanese = '日本語'.repeat(12)
    const source = `timeline\n ${japanese} : ${wide}\n ${'f'.repeat(80)} : Done`
    await page.setContent(figure(await draw(source)))
    const texts = page.locator('.face text')
    assert.equal(await texts.count(), 8)
    assert.deepEqual(await texts.evaluateAll((labels) => labels.flatMap((label) => {
      const box = label.previousElementSibling.getBoundingClientRect()
      const words = label.getBoundingClientRect()
      return words.left < box.left || words.right > box.right || words.top < box.top || words.bottom > box.bottom
        ? [label.textContent] : []
    })), [])
  })
