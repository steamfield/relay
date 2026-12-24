/** Reading a pie: the words of its labels, what its settings give, its commands, and pies inside other diagrams. */
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { compileDocument } from 'relay-diagrams/markdown'
import { parse, toView } from 'relay-diagrams/source'
import { value } from './fixtures.mjs'
import { pieSource, pieView } from './pictures-fixtures.mjs'

const relay = '%%@relay 1\n'
const textAt = (source, { start, end }) => source.slice(start, end)
const read = (source) => value(parse(source))
const names = (...labels) =>
  read('pie\n' + labels.map((label) => label + ' : 1\n').join('')).picture.data.slices.map(({ name }) => name)
const said = (source, diagnostics) =>
  diagnostics.map(({ code, message, repair, range }) => [code, message, repair, textAt(source, range)])
const warned = (source) => said(source, read(source).warnings)
const compiled = (markdown, options) => value(compileDocument(markdown, options))
const fence = (body) => '```mermaid\n' + body + '\n```\n'

/** The only problem in a source where « and » stand around the text it has to point at. */
function refused(written) {
  const source = written.replace(/[«»]/g, '')
  const parsed = parse(source)
  assert.equal(parsed.ok, false, source)
  assert.equal(parsed.diagnostics.length, 1)
  const [{ code, message, repair, range }] = parsed.diagnostics
  assert.deepEqual([range.start, range.end], [written.indexOf('«'), written.indexOf('»') - 1], message)
  return [code, message, repair]
}

test('the mock’s pie gives the complete view before layout', () => {
  assert.deepEqual(value(toView(read(pieSource))), pieView)
})

// Titles and descriptions.

test('a title on the first line is blanked and leaves the header and every other token in place', () => {
  const { title, picture } = read('pie showData title Pets\n"Dogs" : 3 %% by hand\ntitle Cats\n')
  assert.equal(title, 'Cats')
  assert.equal(picture.source, 'pie showData           \n"Dogs" : 3           \n          \n')
})

for (const [what, source, title] of [
  ['the last title', '---\ntitle: Front\n---\npie\ntitle One\ntitle Two\n"a" : 1', 'Two'],
  ['the front matter’s title after an empty one', '---\ntitle: Front\n---\npie\ntitle One\ntitle\n"a" : 1', 'Front'],
  ['the name of its type without a title', 'pie\n"a" : 1', 'Pie chart'],
  ['the title of its view before its own', 'pie title Pets\n"a" : 1\n' + relay + '%%@view pets "All pets"', 'All pets'],
])
  test('a pie is called by ' + what, () => assert.equal(read(source).title, title))

test('text for screen readers is read in both forms, with Windows line endings', () => {
  const source = 'pie\r\n accTitle: Cats &amp; dogs\r\n accDescr {\r\n  One\r\n  two\r\n }\r\n"a" : 1\r\n'
  const { accessible, picture } = read(source)
  assert.deepEqual(accessible, { title: 'Cats & dogs', description: 'One two' })
  assert.equal(picture.source.trimEnd().replace(/\s+/g, ' '), 'pie "a" : 1')
  assert.equal(picture.source.length, source.length)
})

// Names.

for (const [what, label, name] of [
  ['an emoji and an entity', '"🐶 &amp; #quot;cat#quot;"', '🐶 & "cat"'],
  ['Markdown marks', '"`**Late** _parcel_`"', 'Late parcel'],
  ['marks outside a Markdown label', '"**Late**"', '**Late**'],
  ['a line break', '"Late<br/>parcel"', 'Late parcel'],
  ['a tag Mermaid draws', '"<b>Late</b> parcel"', 'Late parcel'],
  ['a tag it doesn’t', '"<script>late</script>"', '<script>late</script>'],
  ['a link over two lines', '"<a href=\'#\'>Late<br>parcel</a>"', 'Late parcel'],
  ['a Markdown image', '"`![Late](a.png)`"', '![Late](a.png)'],
  ['a Markdown list', '"`- Late`"', '• Late'],
])
  test('a slice’s name with ' + what + ' is the text a reader sees', () => assert.deepEqual(names(label), [name]))

test('what Relay leaves out of labels is one warning for each kind, at the header', () => {
  const pie = 'pie\n"$$x$$" : 1\n"$$y$$" : 1\n"fa:fa-car" : 1\n"`[a](https://b.c)`" : 1\n"<img src=x>" : 1\n"<name>" : 1'
  assert.deepEqual(warned(pie), ['math', 'icons', 'links', 'HTML'].map((what) =>
    ['W_IGNORED', 'Relay ignores ' + what + ' in a pie chart.', 'Remove it, or keep it for Mermaid.', 'pie']))
})

// Mistakes.

for (const [what, source, ...expected] of [
  ['no slices', '«pie showData»\ntitle Pets', 'E_UNSUPPORTED', 'This pie chart has no slices.',
    'Add a line such as "Late parcel" : 42.'],
  ['only zeros', 'pie\n"a" : «0»\n"b" : 0', 'E_UNSUPPORTED', 'Every slice of this pie chart is 0.',
    'Give at least one a value above 0.'],
  ['a negative slice', 'pie\n"a" : 1\n"b" : «-2.5»', 'E_SYNTAX', 'A slice can’t be less than 0.',
    'Write a value of 0 or more.'],
  ['25 slices', 'pie\n' + Array.from({ length: 24 }, (_, i) => `"s${i}" : 1\n`).join('') + '«"last" : 1»', 'E_LIMIT',
    'A diagram can have up to 24 slices.', 'Split the diagram.'],
  ['a name of 81 characters', 'pie\n"«' + 'x'.repeat(81) + '»" : 1', 'E_LIMIT', 'Text exceeds 80 code points.',
    'Shorten the text.'],
  ['a value with an exponent', 'pie\n"a" : 1«e»3', 'E_SYNTAX', 'Unexpected character `e`.',
    'Write each slice on its own line, as in "Late parcel" : 42.'],
  ['a last line that stops short', '«pie»\n"a" : 1\n"b"', 'E_SYNTAX',
    'Expected `:` and a value, got a line break; write a section as `"label" : value`, e.g. `"Dogs" : 42`.',
    'Put a colon before the value, as in "Late parcel" : 42.'],
  ['a capital letter', '«Pie»\n"a" : 1', 'E_SYNTAX', 'Expected pie.', 'Write pie in small letters.'],
  ['front matter that never closes', '«---»\ntitle: Pets\npie\n"a" : 1', 'E_SYNTAX',
    'The front matter is never closed. Add a line with `---` after it.', 'Add a line with --- after it.'],
  ['a directive that never closes', 'pie\n«%%{» init\n"a" : 1', 'E_UNSUPPORTED',
    'This directive hides the text after it.', 'Close it with }%%.'],
])
  test('a pie with ' + what + ' is refused at the exact token', () => assert.deepEqual(refused(source), expected))

test('a repeated slice keeps the first value and is one warning with its lines', () => {
  const source = 'pie\n"a" : 1\n"b" : -0\n"a" : 2\n"a" : 3'
  assert.deepEqual(read(source).picture.data.slices, [{ name: 'a', value: 1 }, { name: 'b', value: 0 }])
  assert.deepEqual(warned(source), [['W_IGNORED', 'Relay draws only the first slice called “a”. Lines 4, 5.',
    'Give each slice its own name.', '"a" : 2']])
})

// Settings.

const styled = `---
config:
  theme: dark
  "pie":
    "donutHole": 0.2
    textPosition: far
  themeVariables:
    pieStrokeColor: "#b00020"
    pieOuterStrokeWidth: "5px"
    pie2: navy
    pie1: url(x)
  secure: [theme]
---
%%{init: {"pie": {"donutHole": 0.5}, "themeVariables": {"pie2": "red", "pie3": "${'r'.repeat(300)}"}}}%%
%%{init: {"themeCSS": "x", "fontFamily": "y", "theme": "forest"}}%%
pie
"a" : 1`

test('a pie takes checked options and colors, and the last of each wins', () => {
  const { options, own } = read(styled).picture
  assert.deepEqual(options, { donutHole: 0.5, pieOuterStrokeWidth: 5 })
  const directive = styled.split('\n').find((line) => line.startsWith('%%{init: {"pie"'))
  assert.deepEqual(own.map(({ range, ...color }) => [color, textAt(styled, range)]), [
    [{ name: 'pie2', color: 'red', use: 'ground' }, directive],
    [{ name: 'pieStrokeColor', color: '#b00020', use: 'line' }, '"#b00020"'],
  ])
})

test('every other setting is named once in one warning at the first', () => {
  assert.deepEqual(warned(styled), [['W_IGNORED',
    'Relay ignores these settings: theme, textPosition, pie1, secure, pie3, themeCSS, fontFamily.',
    'Remove them, or keep them for Mermaid.', 'theme']])
})

for (const [what, before, name] of [
  ['a config that isn’t a map', '---\nconfig: 3\n---\n', 'config'],
  ['a key that could reach a prototype', '%%{init: {"__proto__": {"x": 1}}}%%\n', '__proto__'],
  ['a directive that isn’t JSON', '%%{init: {pie: 1}}%%\n', 'init'],
  ['an option beside config', '---\npie:\n  donutHole: 0.8\n---\n', 'pie'],
  ['a donut hole out of range', '%%{init: {"pie": {"donutHole": 0.95}}}%%\n', 'donutHole'],
  ['a variable among the options', '%%{init: {"pie": {"pieStrokeWidth": 2}}}%%\n', 'pieStrokeWidth'],
])
  test(what + ' is ignored and named', () => {
    const source = before + 'pie\n"a" : 1'
    assert.deepEqual(read(source).picture.options, {})
    assert.deepEqual(read(source).warnings.map(({ message }) => message),
      ['Relay ignores these settings: ' + name + '.'])
  })

test('a color for text says what it’s drawn on', () => {
  const [{ range, ...color }] = read('%%{init: {"themeVariables": {"pieLegendTextColor": "#333"}}}%%\npie\n"a" : 1').picture.own
  assert.deepEqual(color, { name: 'pieLegendTextColor', color: '#333', use: 'text', on: 'paper' })
})

// Commands.

test('commands can be between slices', () => {
  const { path, summary, picture } = read(`pie\n${relay}"a" : 1\n%%@view pets\n%%@summary "All of them."\n"b" : 2`)
  assert.deepEqual([path, summary, picture.data.slices.length], ['pets', 'All of them.', 2])
})

for (const command of ['legend a "b"', 'kind picture gateway', 'rows picture a', 'same picture a.b', 'changes a b',
  'subtitle picture "b"', 'owner a b', 'take'])
  test('a pie refuses %%@' + command.split(' ')[0], () => {
    const [name] = command.split(' ')
    assert.deepEqual(refused(`pie\n"a" : 1\n${relay}%%@«${name}»${command.slice(name.length)}`),
      ['E_UNSUPPORTED', 'This diagram can’t use %%@' + name + '.', 'Remove this command.'])
  })

for (const command of ['step a "b"', 'send a -> b', 'then', 'poster a', 'state picture done'])
  test('a pie has no story for %%@' + command.split(' ')[0], () => {
    const [name] = command.split(' ')
    assert.equal(refused(`pie\n"a" : 1\n${relay}%%@«${name}»${command.slice(name.length)}`)[1],
      'Nothing happens in this diagram, so it has no steps.')
  })

test('a command above the header is refused', () => {
  assert.deepEqual(refused('«%%@relay 1»\npie\n"a" : 1'),
    ['E_SYNTAX', 'Command before the chart.', 'Put Relay commands after pie.'])
})

// In a document.

for (const [what, body, mode, disposition, severities] of [
  ['is drawn in plain mode', 'pie\n"a" : 1', 'plain', 'selected', []],
  ['is the host’s in marker mode', 'pie\n"a" : 1', 'marker', 'preserve', []],
  ['with a missing colon is an error', 'pie\n"a" 1', 'plain', 'error', ['error']],
  ['without slices is left to the host with a warning', 'pie', 'plain', 'fallback', ['warning']],
])
  test('an unmarked pie ' + what, () => {
    const { blocks, diagnostics } = compiled(fence(body), { mode })
    assert.deepEqual([blocks[0].disposition, diagnostics.map(({ severity }) => severity)], [disposition, severities])
  })

const shop = 'flowchart LR\nstore[Shop] --> support[Support]\nstore --> depot[Depot]\n'
const inside = 'pie title Why customers call\n"Late" : 42\n'
const adjacent = fence(shop + relay + '%%@view shop "Shop"') + '\n' + fence(inside + relay + '%%@view shop.support')
const embedded = fence(shop.replace('support[Support]', 'support') +
  'mermaid support["Support"] {\n' + inside + '}\n' + relay + '%%@view shop "Shop"')

for (const [how, markdown] of [['in its own fence', adjacent], ['in braces', embedded]])
  test('a pie ' + how + ' has its part’s name, and keeps its title without a warning', () => {
    const { roots: [{ views, index }], diagnostics } = compiled(markdown)
    assert.deepEqual(diagnostics, [])
    const [outer, pie] = views
    assert.deepEqual([pie.path, pie.title, pie.picture.title], ['shop.support', 'Support', 'Why customers call'])
    assert.deepEqual(outer.nodes.find(({ id }) => id === 'support').inside, { type: 'picture', count: 1, name: 'Pie chart' })
    const [part] = pie.nodes
    assert.deepEqual([part.id, part.generated, textAt(markdown, part.range), pie.mentions], ['picture', true, 'pie', []])
    assert.deepEqual([index.views[1].type, index.views[1].name], ['picture', 'Pie chart'])
  })

for (const [what, path] of [['the part Relay made', 'shop.support.picture'], ['a slice', 'shop.support.late'],
  ['something deeper', 'shop.support.picture.more']])
  test('no view opens from ' + what + ' of a pie', () => {
    const { diagnostics } = compiled(adjacent + '\n' + fence('flowchart LR\na\n' + relay + '%%@view ' + path))
    assert.deepEqual(diagnostics.map(({ code, message, repair }) => [code, message, repair]),
      [['E_REFERENCE', 'Nothing opens inside a picture.', 'Use the path of a part in another diagram.']])
  })

for (const id of ['picture', 'late'])
  test('no view borrows ' + id + ' from a pie', () => {
    const markdown = adjacent + '\n' +
      fence('flowchart LR\nshelf --> x\n' + relay + '%%@view shop.depot\n%%@same x shop.support.' + id)
    assert.deepEqual(said(markdown, compiled(markdown).diagnostics), [['E_REFERENCE',
      'A picture isn’t a part of a system.', 'Borrow a part of the system.', 'shop.support.' + id]])
  })

test('colors and warnings of a pie in a quoted list have their places in the document', () => {
  const markdown = '- > ```mermaid\n  > ---\n  > config:\n  >   look: neo\n  >   themeVariables: { pie1: navy }\n  > ---\n' +
    '  > pie\n  > "a" : 1\n  > ```\n'
  const { roots, diagnostics } = compiled(markdown)
  assert.deepEqual([textAt(markdown, roots[0].views[0].picture.own[0].range), textAt(markdown, diagnostics[0].range)],
    ['navy', 'look'])
})
