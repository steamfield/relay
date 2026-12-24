/** What a pie says, where an author can put it, and the text a diagnostic points at. */
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { compileDocument } from 'relay-diagrams/markdown'
import { parse, toView } from 'relay-diagrams/source'
import { bodies, value } from './fixtures.mjs'
import { pieSource, pieView } from './pictures-fixtures.mjs'

const read = (source) => value(parse(source))
const one = 'pie\n"A" : 1'
const slices = Array.from({ length: 24 }, (_, n) => `"S${n + 1}" : 1`).join('\n')
const fence = (body) => '```mermaid\n' + body.trimEnd() + '\n```\n'
const at = (source, range) => source.slice(range.start, range.end)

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

test('the four reasons for calling keep their values, title and showData in one chart', () => {
  assert.deepEqual(value(toView(read(pieSource))), pieView)
})

for (const [header, title] of [
  ['pie title Pets\ntitle Adopted', 'Adopted'],
  ['pie', 'Animals'],
])
  test('the heading is ' + title + ' and Mermaid gets just the header and slices', () => {
    const source = `---\ntitle: Animals\n---\n${header}\n"Dogs": 3`
    const view = read(source)
    assert.equal(view.title, title)
    assert.equal(view.picture.source.trim().replace(/\s+/g, ' '), 'pie "Dogs": 3')
    assert.equal(view.picture.source.indexOf('"Dogs"'), source.indexOf('"Dogs"'))
  })

for (const description of ['accDescr: Sales by region', 'accDescr {\r\n Sales by region\r\n}'])
  test('accessible words stay out of the drawing with ' + description.split(/\r/)[0], () => {
    const source = ['pie', 'accTitle: Sales', description, '"🌍 &amp; sea": 2', '"`**Land**`": 1'].join('\r\n')
    const { accessible, picture } = read(source)
    assert.deepEqual(accessible, { title: 'Sales', description: 'Sales by region' })
    assert.doesNotMatch(picture.source, /accTitle|accDescr|Sales|region/)
    assert.deepEqual(picture.data.slices, [{ name: '🌍 & sea', value: 2 }, { name: 'Land', value: 1 }])
  })

for (const [source, expected] of [
  ['Pie\n"A": 1', ['E_SYNTAX', 'Pie', 'Expected pie.', 'Write pie in small letters.']],
  ['pie', ['E_UNSUPPORTED', 'pie', 'This pie chart has no slices.', 'Add a line such as "Late parcel" : 42.']],
  ['pie\n"A": 0\n"B": 0.0', [
    'E_UNSUPPORTED', '0', 'Every slice of this pie chart is 0.', 'Give at least one a value above 0.',
  ]],
  ['pie\n"A" : -2.5', ['E_SYNTAX', '-2.5', 'A slice can’t be less than 0.', 'Write a value of 0 or more.']],
  [`pie\n${slices}\n"S25" : 1`, [
    'E_LIMIT', '"S25" : 1', 'A diagram can have up to 24 slices.', 'Split the diagram.',
  ]],
  ['%%@relay 1\n' + one, ['E_SYNTAX', '%%@relay 1', 'Command before the chart.', 'Put Relay commands after pie.']],
])
  test(expected[2], () => assert.deepEqual(refusal(source), expected))

test('an exponent is a syntax error at the e', () => {
  assert.deepEqual(refusal('pie\n"A" : 1e3').slice(0, 2), ['E_SYNTAX', 'e'])
})

test('the first slice wins and the repeated line is marked', () => {
  const source = one + '\n"A" : 12'
  const { warnings, picture } = read(source)
  assert.deepEqual(picture.data.slices, [{ name: 'A', value: 1 }])
  assert.deepEqual(finding(source, warnings), [
    'W_IGNORED', '"A" : 12', 'Relay draws only the first slice called “A”.', 'Give each slice its own name.',
  ])
})

for (const [kind, label] of [
  ['HTML', '<div>Dogs</div>'], ['links', '`[Dogs](https://example.test)`'],
  ['math', '$$x^2$$'], ['icons', 'fa:fa-dog'],
])
  test('the pie warns about ' + kind + ' at the header', () => {
    const source = `pie\n"${label}": 1`
    const [code, token, message, repair] = finding(source, read(source).warnings)
    assert.deepEqual([code, token, repair], ['W_IGNORED', 'pie', 'Remove it, or keep it for Mermaid.'])
    assert.ok(message.toLowerCase().includes(kind.toLowerCase()))
  })

test('24 slices fit, including a name of 80 characters', () => {
  const { picture, warnings } = read('pie\n' + slices.replace('S1"', 'x'.repeat(80) + '"'))
  assert.equal(picture.data.slices.length, 24)
  assert.deepEqual(warnings, [])
})

test('an 81-character slice name is over the limit', () => {
  const name = 'x'.repeat(81)
  const [code, token] = refusal(`pie\n"${name}": 1`)
  assert.equal(code, 'E_LIMIT')
  assert.ok(token.includes(name))
})

const front = `---
config:
  pie:
    "donutHole": 0.2
  themeVariables:
    pieStrokeColor: "#334455"
    pie2: "#abcdef"
---
`
const init = '%%{init: {"pie":{"donutHole":0.6},"themeVariables":{"pie2":"#123456"}}}%%'

for (const [what, settings, hole, color] of [
  ['front matter', front, 0.2, '#abcdef'],
  ['a later directive', front + init + '\n', 0.6, '#123456'],
])
  test('the pie takes its options and ordered colors from ' + what, () => {
    const source = settings + one
    const { picture, warnings } = read(source)
    assert.deepEqual(warnings, [])
    assert.equal(picture.source.trim(), one)
    assert.deepEqual(picture.options, { donutHole: hole })
    assert.deepEqual(picture.own.map(({ name, color, use }) => [name, color, use]), [
      ['pie2', color, 'ground'], ['pieStrokeColor', '#334455', 'line'],
    ])
    const token = at(source, picture.own[0].range)
    if (settings === front) assert.ok(token.includes(color))
    else assert.equal(token, init)
  })

test('settings for other types and unsafe settings get one warning at the first key', () => {
  const source = `---
config:
  theme: forest
  secure: []
  themeCSS: red
  fontFamily: Georgia
  xyChart:
    width: 300
---
${one}`
  const { picture, warnings } = read(source)
  assert.deepEqual(picture.options, {})
  assert.deepEqual(picture.own, [])
  assert.equal(picture.source.trim(), one)
  const [code, token, message, repair] = finding(source, warnings)
  assert.deepEqual([code, token, repair], ['W_IGNORED', 'theme', 'Remove them, or keep them for Mermaid.'])
  assert.match(message, /^Relay ignores these settings: /)
  for (const key of ['theme', 'secure', 'themeCSS', 'fontFamily', 'xyChart'])
    assert.match(message, new RegExp('\\b' + key + '\\b'))
})

test('the marker, view and summary can be interleaved with slices', () => {
  const { path, summary, picture, warnings } = read(
    one + '\n%%@relay 1\n"B": 2\n%%@view calls\n"C": 3\n%%@summary "This month"',
  )
  assert.deepEqual([path, summary, picture.data.slices.length, warnings], ['calls', 'This month', 3, []])
})

const story = ['step', 'send', 'then', 'poster', 'state']
for (const name of [...story, 'legend', 'kind', 'subtitle', 'rows', 'same', 'changes', 'owner', 'take'])
  test('a pie refuses %%@' + name + ' before looking at its arguments', () => {
    const reason = story.includes(name)
      ? ['Nothing happens in this diagram, so it has no steps.',
        'Put the step in a flowchart, a sequence or a state diagram.']
      : [`This diagram can’t use %%@${name}.`, 'Remove this command.']
    assert.deepEqual(refusal(one + '\n%%@relay 1\n%%@' + name), ['E_UNSUPPORTED', name, ...reason])
  })

for (const [what, source, mode, disposition, codes] of [
  ['selected in plain mode', one, 'plain', 'selected', []],
  ['left alone in marker mode', one, 'marker', 'preserve', []],
  ['an error without a colon', 'pie\n"A" 1', 'plain', 'error', [['E_SYNTAX', 'error']]],
  ['left to the host without slices', 'pie', 'plain', 'fallback', [['E_UNSUPPORTED', 'warning']]],
  ['left to the host over the limit', `pie\n${slices}\n"Last":1`, 'plain', 'fallback', [['E_LIMIT', 'warning']]],
])
  test('an unmarked pie is ' + what, () => {
    const { blocks, roots, diagnostics } = value(compileDocument(fence(source), { mode }))
    assert.deepEqual(blocks.map((block) => block.disposition), [disposition])
    assert.deepEqual(roots.map((root) => root.views[0].type), disposition === 'selected' ? ['picture'] : [])
    assert.deepEqual(diagnostics.map(({ code, severity }) => [code, severity]), codes)
  })

test('the generated part has only the header as its location and no references to rename', () => {
  const source = '\n  ' + one
  const { nodes, mentions } = read(source)
  assert.deepEqual(nodes.map(({ id, generated, range }) => [id, generated, at(source, range)]),
    [['picture', true, 'pie']])
  assert.deepEqual(mentions, [])
})

const [shop, calls] = bodies('tests/fixtures/pie-inside')
const separate = fence(shop) + fence(calls)
const embedded = fence(`flowchart LR
  store --> support
  mermaid support["Support"] {
${calls.replace('%%@view shop.support\n', '')}}
%%@relay 1
%%@view shop "Shop"`)

for (const [where, markdown] of [['its own fence', separate], ['braces', embedded]])
  test('a pie in ' + where + ' takes the part’s name and keeps its heading', () => {
    const { roots, diagnostics } = value(compileDocument(markdown))
    assert.deepEqual(diagnostics, [])
    const [{ views: [parent, child], index }] = roots
    assert.deepEqual([child.path, child.title, child.picture.title],
      ['shop.support', 'Support', 'Why customers call'])
    assert.deepEqual(parent.nodes.find(({ id }) => id === 'support').inside,
      { type: 'picture', count: 1, name: 'Pie chart' })
    assert.equal(index.views[1].name, 'Pie chart')
  })

for (const [command, token, message, repair] of [
  ['%%@view shop.support.picture.more', 'picture', 'Nothing opens inside a picture.',
    'Use the path of a part in another diagram.'],
  ['%%@view shop.support.picture', 'picture', 'Nothing opens inside a picture.',
    'Use the path of a part in another diagram.'],
  ['%%@view shop.store\n%%@same x shop.support.picture', 'shop.support.picture',
    'A picture isn’t a part of a system.', 'Borrow a part of the system.'],
])
  test(command.split('\n').at(-1) + ' gives a reference error', () => {
    const markdown = separate + fence('flowchart LR\nx --> y\n%%@relay 1\n' + command)
    const { diagnostics } = value(compileDocument(markdown))
    assert.deepEqual(finding(markdown, diagnostics), ['E_REFERENCE', token, message, repair])
  })
