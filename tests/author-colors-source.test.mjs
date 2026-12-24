/** An author's colors, before the host supplies a palette or a named swatch. */
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { compileDocument } from '@steamfield/relay/markdown'
import { parse } from '@steamfield/relay/source'
import { value } from './fixtures.mjs'

const flow = (body) => 'flowchart LR\n' + body
const read = (body) => value(parse(flow(body)))
const at = (source, { start, end, line, column }) => [source.slice(start, end), line, column]

function problem(source, code) {
  const result = parse(source)
  assert.equal(result.ok, false)
  assert.equal(result.diagnostics.length, 1)
  const [error] = result.diagnostics
  assert.deepEqual([error.code, error.severity], [code, 'error'])
  assert.ok(error.message && error.repair)
  return error
}

test('a class overrides the default and a style overrides the class one property at a time', () => {
  const { parts } = read([
    'a --> b --> c',
    'classDef default fill:ivory,stroke:gray,color:navy',
    'classDef broken fill:salmon,stroke:maroon',
    'class a,b broken',
    'style a stroke:black',
  ].join('\n')).styles
  const colors = (id) => {
    const { fill, line, text } = parts.get(id)
    return [fill.color, line.color, text.color]
  }
  assert.deepEqual(colors('a'), ['salmon', 'black', 'navy'])
  assert.deepEqual(colors('b'), ['salmon', 'maroon', 'navy'])
  assert.deepEqual(colors('c'), ['ivory', 'gray', 'navy'])
  assert.ok(parts.get('a').fill.origin)
  assert.equal(parts.get('a').fill.origin, parts.get('b').fill.origin)
  assert.notEqual(parts.get('a').line.origin, parts.get('b').line.origin)
})

test('a later style on the same line wins and keeps the spelling and alpha of the winning value', () => {
  const source = flow('a\nstyle a fill:red,color:Black;style a fill: #FF000080')
  const { fill, text } = value(parse(source)).styles.parts.get('a')
  assert.deepEqual([fill.color, ...at(source, fill.range)], ['#FF000080', '#FF000080', 3, 44])
  assert.equal(text.color, 'Black')
})

test('a definition after an inline class replaces the swatch of the same name', () => {
  const { styles } = read('a[Pay]:::red --> b\nclassDef red fill:#f4a6a0')
  const { fill, swatch } = styles.parts.get('a')
  assert.deepEqual([fill.color, swatch], ['#f4a6a0', undefined])
})

test('inline and separate classes without definitions keep their names for the host', () => {
  const source = flow('a:::red --> b:::green --> c\nclass c broken')
  const { styles, warnings } = value(parse(source))
  assert.deepEqual(warnings, [])
  assert.deepEqual(['a', 'b', 'c'].map((id) => {
    const { name, range } = styles.parts.get(id).swatch
    return [name, ...at(source, range)]
  }), [
    ['red', 'red', 2, 5],
    ['green', 'green', 2, 17],
    ['broken', 'broken', 3, 9],
  ])
})

test('a group gets its own ground and outline, leaving its members alone', () => {
  const { styles, warnings } = read(
    'subgraph svc[Service]\na --> b\nend\nstyle svc fill:#ffd,stroke:navy',
  )
  const { fill, line } = styles.groups.get('svc')
  assert.deepEqual([fill.color, line.color, styles.parts.size, warnings], ['#ffd', 'navy', 0, []])
})

test('a numbered link style follows parallel links and does not acquire Mermaid’s implicit fill', () => {
  const { styles, warnings } = read('a --> b\na --> b\nlinkStyle 0 stroke:#333')
  assert.deepEqual([...styles.links.keys()], ['a>b'])
  assert.deepEqual(Object.keys(styles.links.get('a>b')), ['line'])
  assert.equal(styles.links.get('a>b').line.color, '#333')
  assert.deepEqual(warnings, [])
})

test('a list of link numbers changes the default only on those links', () => {
  const source = flow('a --> b --> c\na --> b\nlinkStyle default stroke:blue\nlinkStyle 0,2 stroke:red')
  const { links } = value(parse(source)).styles
  assert.deepEqual(['a>b', 'b>c', 'a>b#2'].map((id) => {
    const { color, range } = links.get(id).line
    return [color, ...at(source, range)]
  }), [
    ['red', 'red', 5, 22],
    ['blue', 'blue', 4, 26],
    ['red', 'red', 5, 22],
  ])
})

test('a class assigned to a written link ID colors the link and creates no part', () => {
  const { nodes, styles } = read('a pay@--> b\nclassDef slow stroke:purple\nclass pay slow')
  assert.deepEqual(nodes.map(({ id }) => id), ['a', 'b'])
  assert.deepEqual([...styles.links.keys()], ['pay'])
  assert.equal(styles.links.get('pay').line.color, 'purple')
  assert.equal(styles.parts.has('pay'), false)
})

test('link numbers include a spacer even though it has no line to color', () => {
  const { links } = read('a --> b\nb ~~~ c\nc --> d\nlinkStyle 2 stroke:purple').styles
  assert.deepEqual([...links.keys()], ['c>d'])
  assert.equal(links.get('c>d').line.color, 'purple')
})

test('a link number past the last link keeps Mermaid’s syntax error', () => {
  const source = flow('a --> b\nlinkStyle 5 stroke:navy')
  const { message, range } = problem(source, 'E_SYNTAX')
  assert.match(message, /linkStyle 5/)
  assert.deepEqual(at(source, range), ['linkStyle 5 stroke:navy', 3, 1])
})

test('a style for a missing part warns at its name without adding a part', () => {
  const source = flow('a --> b\nstyle missing fill:blue')
  const { nodes, warnings } = value(parse(source))
  assert.deepEqual(nodes.map(({ id }) => id), ['a', 'b'])
  assert.deepEqual(warnings.map(({ code, severity, range }) => [code, severity, ...at(source, range)]),
    [['W_IGNORED', 'warning', 'missing', 3, 7]])
})

test('a quoted list keeps the source positions of a class, its legend color and a swatch', () => {
  const source = [
    '- > ~~~mermaid',
    '  > flowchart LR',
    '  >   a[Pay]:::broken --> b:::later',
    '  >   classDef broken fill:#f4a6a0,stroke:#333',
    '  >   %%@relay 1',
    '  >   %%@legend broken "Down right now"',
    '  > ~~~',
  ].join('\r\n')
  const { roots, diagnostics } = value(compileDocument(source))
  assert.deepEqual(diagnostics, [])
  const { parts, legend } = roots[0].views[0].styles
  assert.deepEqual(at(source, parts.get('a').fill.range), ['#f4a6a0', 4, 28])
  assert.deepEqual(at(source, parts.get('a').line.range), ['#333', 4, 43])
  assert.deepEqual(at(source, parts.get('b').swatch.range), ['later', 3, 31])
  assert.deepEqual(legend.map(({ label, color }) => [label, ...at(source, color.fill.range)]),
    [['Down right now', '#f4a6a0', 4, 28]])
})

test('a box and nested rects keep the colors at their own headings', () => {
  const source = 'sequenceDiagram\nbox red First\nparticipant A\nend\nbox rgb(0, 1, 2) Second\n' +
    'participant B\nend\nrect blue\nrect green\nA->>B: Hi\nend\nend'
  const { groups, warnings, styles } = value(parse(source))
  assert.deepEqual(groups.map(({ label }) => label), ['First', 'Second'])
  assert.deepEqual(warnings, [])
  const written = ({ fill }) => [fill.color, ...at(source, fill.range)]
  assert.deepEqual(written(styles.groups.get('First')), ['red', 'red', 2, 5])
  assert.deepEqual(written(styles.groups.get('Second')), ['rgb(0, 1, 2)', 'rgb(0, 1, 2)', 5, 5])
  assert.deepEqual(written(styles.grounds.get('item-1')), ['blue', 'blue', 8, 6])
  assert.deepEqual(written(styles.grounds.get('item-2')), ['green', 'green', 9, 6])
})

test('a sequence legend names the color word of a box or rect before the first message', () => {
  const source = 'sequenceDiagram\n%%@relay 1\n%%@legend blue "In progress"\n%%@legend red "Outside"\n' +
    'box red Bank\nparticipant B\nend\nrect blue\nA->>B: Pay\nend'
  const { styles } = value(parse(source))
  assert.deepEqual(styles.legend.map(({ label, color }) => [label, color.fill.color]),
    [['In progress', 'blue'], ['Outside', 'red']])
})

test('a class used twice without an explanation gets one note and no warning or legend row', () => {
  const { styles, notes, warnings } = read('a:::broken --> b:::broken\nclassDef broken fill:red')
  assert.deepEqual([styles.legend, warnings, notes.length], [[], [], 1])
  assert.match(notes[0], /\bbroken\b/)
  assert.match(notes[0], /legend/i)
})

test('the legend explains a class, even when one part overrides its fill', () => {
  const { styles, notes } = read(
    'a:::broken --> b\nclassDef broken fill:salmon\nstyle a fill:yellow\n' +
    '%%@relay 1\n%%@legend broken "Down right now"',
  )
  assert.equal(styles.parts.get('a').fill.color, 'yellow')
  assert.deepEqual(styles.legend.map(({ label, color }) => [label, color.fill.color]),
    [['Down right now', 'salmon']])
  assert.deepEqual(notes, [])
})

test('a swatch can have a legend up to 60 characters long', () => {
  const label = 'x'.repeat(59) + '🚀'
  const { legend } = read('a:::broken\n%%@relay 1\n%%@legend broken "' + label + '"').styles
  assert.deepEqual(legend.map(({ label, color }) => [label, color.swatch.name]), [[label, 'broken']])
})

for (const [what, command, code, token, line] of [
  ['an unknown class', 'missing "Down"', 'E_REFERENCE', 'missing', 4],
  ['a repeated class', 'red "Down"\n%%@legend red "Again"', 'E_CONFLICT', 'red', 5],
  ['61 characters', 'red "' + 'x'.repeat(61) + '"', 'E_LIMIT', '"' + 'x'.repeat(61) + '"', 4],
  ['unquoted words', 'red Down', 'E_SYNTAX', '%%@legend red Down', 4],
]) {
  test('the legend refuses ' + what, () => {
    const source = flow('a:::red\n%%@relay 1\n%%@legend ' + command)
    const { range } = problem(source, code)
    assert.deepEqual(at(source, range).slice(0, 2), [token, line])
  })
}

for (const [what, statement, token, column] of [
  ['a short hex value', 'style a fill: #12,stroke:#fff', '#12', 15],
  ['a class text color', 'classDef hot color:currentColor', 'currentColor', 20],
  ['a link stroke', 'linkStyle 0 stroke:#zzz', '#zzz', 20],
  ['a 10,000 character color', 'style a fill:' + 'x'.repeat(10000), 'x'.repeat(10000), 14],
  // Mermaid stops at the opening delimiter of a function before Relay sees a color.
  ['a URL', 'style a fill:url(x)', '(', 17],
  ['a CSS variable', 'classDef hot fill:var(--brand)', '(-', 22],
  ['a gradient', 'linkStyle 0 stroke:linear-gradient(red,blue)', '(', 35],
]) {
  test('the syntax error points at ' + what, () => {
    const source = flow('a --> b\n' + statement)
    const { range } = problem(source, 'E_SYNTAX')
    assert.deepEqual(at(source, range), [token, 3, column])
  })
}

test('an unreadable color in a quoted fence points at just the value in the original document', () => {
  const source = '> ~~~mermaid\n> flowchart LR\n> a\n> style a fill:navy,stroke:#12\n> %%@relay 1\n> ~~~'
  const { diagnostics } = value(compileDocument(source))
  assert.deepEqual(diagnostics.map(({ code, range }) => [code, ...at(source, range)]),
    [['E_SYNTAX', '#12', 4, 28]])
})

test('ignored properties are grouped across statements, keeping the first token and all lines', () => {
  const source = flow([
    'a --> b',
    'classDef hot fill:red,stroke-width:2px,font-family:Arial',
    'class a hot',
    'style b stroke-width:3px,stroke-dasharray:5 5,animation:fade',
    'linkStyle 0 stroke:blue,stroke-dasharray:2 2',
    'style a font-family:serif',
  ].join('\n'))
  const { warnings, styles } = value(parse(source))
  assert.equal(styles.parts.get('a').fill.color, 'red')
  assert.equal(styles.links.get('a>b').line.color, 'blue')
  assert.equal(warnings.length, 4)
  for (const [token, line, column, lines] of [
    ['stroke-width', 3, 23, /\b3\b.*\b5\b/],
    ['font-family', 3, 40, /\b3\b.*\b7\b/],
    ['stroke-dasharray', 5, 26, /\b5\b.*\b6\b/],
    ['animation', 5, 47, /animation/i],
  ]) {
    const warning = warnings.find(({ range }) => at(source, range)[0] === token)
    assert.ok(warning, token)
    assert.deepEqual([warning.code, warning.severity, ...at(source, warning.range)],
      ['W_IGNORED', 'warning', token, line, column])
    assert.match(warning.message, lines)
  }
})

test('a size in a group and one outside it share a warning at the first property', () => {
  const source = flow(
    'subgraph svc[Service]\na --> b\nstyle a fill:blue,font-size:14px\nend\nstyle b font-size:12px',
  )
  const { warnings, styles } = value(parse(source))
  assert.equal(styles.parts.get('a').fill.color, 'blue')
  assert.deepEqual(warnings.map(({ code, range }) => [code, ...at(source, range)]),
    [['W_IGNORED', 'font-size', 4, 19]])
  assert.match(warnings[0].message, /\b4\b.*\b6\b/)
})

test('repeated theme directives give one warning listing both lines', () => {
  const source = '%%{init: {"theme": "dark"}}%%\n%% title\n%%{init: {"theme": "neutral"}}%%\n' +
    flow('a --> b')
  const { warnings } = value(parse(source))
  assert.deepEqual(warnings.map(({ code, range }) => [code, range.line]), [['W_IGNORED', 1]])
  assert.match(warnings[0].message, /\b1\b.*\b3\b/)
})
