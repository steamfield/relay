/** Timelines, from source to drawing and spoken description. */
import assert from 'node:assert/strict'
import { after, before, test } from 'node:test'
import { chromium, webkit } from 'playwright-core'
import { compile } from '@steamfield/relay'
import { renderFigure, renderSvg } from '@steamfield/relay/render'
import { parse, toView } from '@steamfield/relay/source'
import { value } from './fixtures.mjs'
import { typeExamples, listOf, look, spoken } from './pictures-types-fixtures.mjs'
import { finding, refusal } from './source-findings.mjs'

const read = (source) => value(parse(source))
const dataOf = (source) => read(source).picture.data
/** `count` lines, made from the numbers 1 and up. */
const lines = (count, line) => Array.from({ length: count }, (_, i) => line(i + 1)).join('\n')

// What they say

test(`the timeline example gives its data and the parsed view`, () => {
  const { source, view } = typeExamples.timeline
  assert.deepEqual(read(source).picture, view.picture)
  const { title, ...rest } = value(toView(read(source)))
  const { title: heading, ...expected } = view
  assert.deepEqual(rest, expected)
  assert.equal(title, heading)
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

test('the direction stays in the source and the title stays outside it', () => {
  const { title, picture } = read('timeline TD\n  title Two years\n  2023 : First order')
  assert.equal(title, 'Two years')
  assert.equal(picture.data.runsDown, true)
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
  ['eight periods go across', plainTimeline(8), 8, 'wide', 'across'],
  ['the ninth period sends a timeline down', plainTimeline(9), 9, 'wide', 'down'],
  ['TD sends three periods down', plainTimeline(3, 'timeline TD'), 3, 'wide', 'down'],
  ['three periods go down on a phone', plainTimeline(3), 3, 'compact', 'down'],
])
  test(what, async (t) => {
    const drawn = await look(browsers, t, value(await compile(source)), { layout })
    assert.equal(directionOf(placesOf(drawn, periodNames(count))), direction)
    isReadable(drawn)
    assert.ok(drawn.width <= (layout === 'wide' ? 1088 : 328), `${drawn.width} px`)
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

const draw = async (source) => value(await compile(source))
const figure = (scene) => value(renderFigure(scene, { instanceId: 'example' }))
const rows = (n, text) => Array.from({ length: n }, (_, i) => text + i).join('\n')

test('a period above the first section stands alone, even beside the header', () => {
  const source = 'timeline XY\n section Empty\n section Now\n "Jan" : a :: b\n : **x** : "`**y**`"'
  assert.deepEqual(read(source).picture.data.sections, [
    { name: '', periods: [{ name: 'XY', events: [] }] },
    { name: 'Empty', periods: [] },
    { name: 'Now', periods: [{ name: '"Jan"', events: ['a :', 'b', '**x**', 'y'] }] },
  ])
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
  assert.equal(picture.source, 'timeline LR\n Jan : First')
  assert.deepEqual(picture.data.sections, [{ name: '', periods: [{ name: 'Jan', events: ['First'] }] }])
  assert.deepEqual([...layouts.compact.picture.svg.matchAll(/>([^<]+)<\/text>/g)].map((m) => m[1]),
    ['Jan', 'First'])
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
