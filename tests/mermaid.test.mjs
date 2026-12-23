/** Mermaid's own parser reads the graph. Relay says what is wrong, and exactly where. */
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { compileDocument } from 'relay-diagrams/markdown'
import { parse } from 'relay-diagrams/source'
import cases from './mermaid/flowchart-cases.json' with { type: 'json' }
import specs from './mermaid/flowchart-v12-specs.json' with { type: 'json' }
import { value } from './fixtures.mjs'

/** The code and the text a problem points at. */
function problem(graph) {
  const source = 'flowchart LR\n' + graph
  const parsed = parse(source)
  assert.equal(parsed.ok, false, graph)
  const [{ code, message, repair, range }] = parsed.diagnostics
  return { code, at: source.slice(range.start, range.end), line: range.line, column: range.column, message, repair }
}

test('a syntax error has the parser’s own explanation, its place and what to write instead', () => {
  const unclosed = problem('a --> b[Orders')
  assert.deepEqual([unclosed.code, unclosed.at, unclosed.line, unclosed.column], ['E_SYNTAX', '[', 2, 8])
  assert.match(unclosed.message, /Unclosed node label/)
  assert.match(unclosed.repair, /\]/)

  const missing = problem('a --> b\nb -->')
  assert.deepEqual([missing.code, missing.line], ['E_SYNTAX', 3])
  assert.notEqual(missing.at, '')
  assert.match(missing.message, /Expected a node id/)
  assert.match(missing.repair, /node/i)

  const stray = problem('a --> b\nend')
  assert.deepEqual([stray.code, stray.at, stray.line, stray.column], ['E_SYNTAX', 'end', 3, 1])
})

test('only the first of several errors is reported', () => {
  const parsed = parse('flowchart LR\na[x\nb --> \nend')
  assert.deepEqual([parsed.ok, parsed.diagnostics.length], [false, 1])
  assert.equal(parsed.diagnostics[0].range.line, 2)
})

for (const [what, graph, at] of [
  ['a hexagon', 'a --> b{{Prepare}}', '{{Prepare}}'],
  ['a named shape', 'a --> b@{ shape: cyl }', '@{ shape: cyl }'],
  ['a class on a part', 'a:::red --> b', ':::red'],
  ['a class definition', 'a --> b\nclassDef red fill:#f00', 'classDef red fill:#f00'],
  ['a style', 'a --> b\nstyle a fill:#f00', 'style a fill:#f00'],
  ['a click', 'a --> b\nclick a "https://example.com"', 'click a "https://example.com"'],
  ['an invisible link', 'a ~~~ b', '~~~'],
  ['a link with two arrows', 'a <--> b', '<-->'],
  ['a longer link', 'a ---> b', '--->'],
  ['a link with no arrow', 'a --- b', '---'],
  ['a nested group', 'subgraph one[One]\nsubgraph two[Two]\na\nend\nend', 'subgraph two[Two]'],
  ['a direction inside a group', 'subgraph one[One]\ndirection TB\na\nend', 'direction TB'],
])
  test('Mermaid allows ' + what + ', and Relay says it can’t draw it yet', () => {
    const { code, at: found } = problem(graph)
    assert.deepEqual([code, found], ['E_UNSUPPORTED', at])
  })

test('another diagram type is left for later instead of being called a mistake', () => {
  for (const type of ['sequenceDiagram\nA->>B: Pay', 'stateDiagram-v2\n[*] --> Open', 'classDiagram\nA <|-- B'])
    assert.equal(parse(type).diagnostics[0].code, 'E_UNSUPPORTED', type)
})

test('an error in a quoted list keeps its place in the document', () => {
  const markdown = '- > ```mermaid\n  > flowchart LR\n  >   shop --> pay{{Pay}}\n  >\n  >   %%@relay 1\n  > ```\n'
  const [{ code, range }] = value(compileDocument(markdown)).diagnostics
  assert.deepEqual([code, markdown.slice(range.start, range.end), range.line], ['E_UNSUPPORTED', '{{Pay}}', 3])
})

test('Windows line endings do not move an error', () => {
  const source = 'flowchart LR\r\na --> b\r\nb --> c{{Go}}\r\n'
  const [{ range }] = parse(source).diagnostics
  assert.deepEqual(
    [source.slice(range.start, range.end), range.line, range.column],
    ['{{Go}}', 3, 8],
  )
})

test('Relay reads as many of Mermaid’s own cases as it did before', () => {
  // Raise this number when Relay draws more of Mermaid. It never goes down.
  assert.equal([...cases, ...specs].filter(({ source }) => parse(source).ok).length, 109)
})
