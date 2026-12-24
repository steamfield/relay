/**
 * Mermaid's own test sources, and the ordinary ways people write a flowchart.
 *
 * `tests/mermaid/` holds two files copied from the mermaid-v13 repository at @mermaid-js/core@13.0.0, with
 * Mermaid's license.
 */
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { parseFlowchart } from '@mermaid-js/diagram-flowchart/language'
import { renamePart } from '@steamfield/relay/author'
import { compileDocument } from '@steamfield/relay/markdown'
import { prepareDocument } from '@steamfield/relay/publish'
import { parse } from '@steamfield/relay/source'
import cases from './mermaid/flowchart-cases.json' with { type: 'json' }
import specs from './mermaid/flowchart-v12-specs.json' with { type: 'json' }
import { value } from './fixtures.mjs'

const view = (graph) => value(parse('flowchart LR\n' + graph))
const links = (parsed) => parsed.edges.map(({ from, to, label }) => [from, to, label].filter(Boolean).join(' '))
/** The code of the first problem and the text it points at. */
function problem(source) {
  const parsed = parse(source)
  assert.equal(parsed.ok, false, source)
  const [{ code, range, expected }] = parsed.diagnostics
  return [code, source.slice(range.start, range.end), ...(expected ? [expected] : [])]
}

/** The IDs a graph itself names. Mermaid also makes a part for each name that only a style mentions. */
const namesIn = (statements) =>
  statements.flatMap(({ type, name, children = [] }) => [
    ...(type === 'Node' || type === 'Embed' ? [name] : []),
    ...namesIn(children),
  ])

for (const { id, source } of [...cases, ...specs])
  test('Mermaid’s case ' + id + ' is drawn the way Mermaid reads it, or refused at an exact place', () => {
    const { ast, model, diagnostics } = parseFlowchart(source)
    const named = new Set(namesIn(ast.children))
    const vertices = model.vertices.filter((vertex) => named.has(vertex.id))
    const valid = !diagnostics.some(({ severity }) => severity === 'error')
    const parsed = parse(source)
    if (parsed.ok) {
      assert.ok(valid, 'Mermaid refuses this')
      // Mermaid lists a group with the parts when a link names it.
      const groups = new Set(model.subgraphs.map((group) => group.id))
      assert.deepEqual(
        parsed.value.nodes.map((node) => node.id).sort(),
        vertices.map((vertex) => vertex.id).filter((id) => !groups.has(id)).sort(),
      )
      assert.deepEqual(
        parsed.value.groups
          .flatMap(({ id, nodes, parent }) => [[id, parent ?? null], ...nodes.map((node) => [node, id])])
          .sort(),
        model.subgraphs
          .flatMap(({ id, nodes }) => [
            ...(model.subgraphs.some((group) => group.nodes.includes(id)) ? [] : [[id, null]]),
            ...nodes.map((node) => [node, id]),
          ])
          .sort(),
      )
      assert.deepEqual(
        parsed.value.edges.map(({ from, to }) => [from, to]),
        model.edges.filter(({ stroke }) => stroke !== 'invisible').map(({ start, end }) => [start, end]),
      )
      return
    }
    const [{ code, range }] = parsed.diagnostics
    // Mermaid draws an empty picture for a graph with no parts.
    if (valid && vertices.length) assert.ok(['E_UNSUPPORTED', 'E_LIMIT'].includes(code), code)
    assert.ok(0 <= range.start && range.start <= range.end && range.end <= source.length)
    if (source.trim()) assert.ok(range.end > range.start, 'the range is empty')
  })

for (const [what, graph, expected] of [
  ['no spaces', 'a-->b-->c', ['a b', 'b c']],
  ['semicolons', 'a-->b;b-->c;', ['a b', 'b c']],
  ['several parts at once', 'a & b --> c & d', ['a c', 'a d', 'b c', 'b d']],
  ['a link that continues on the next line', 'a -->\nb\n--> c', ['a b', 'b c']],
  ['text in the middle of a link', 'a -- pay now --> b == ship ==> c -. later .-> d', ['a b pay now', 'b c ship', 'c d later']],
  ['quoted text on a link', 'a -->|"pay (card)"| b', ['a b pay (card)']],
  ['a repeated link', 'a --> b\na --> b', ['a b', 'a b']],
  ['a link back to the same part', 'a --> a', ['a a']],
  ['every one of these at once', 'api-gateway-->db & cache;db-->db', ['api-gateway db', 'api-gateway cache', 'db db']],
])
  test('a flowchart with ' + what + ' is drawn', () => assert.deepEqual(links(view(graph)), expected))

test('a group with nothing in it is refused at its name', () => {
  assert.deepEqual(problem('flowchart LR\nsubgraph team[Our team]\nend\na --> b'), ['E_UNSUPPORTED', 'team'])
})

test('a header without a direction runs top to bottom', () => {
  assert.equal(value(parse('flowchart\na --> b')).direction, 'TB')
})

test('entity codes and Markdown marks become the text they stand for, once', () => {
  const [a, b, c] = view('a["C#35; &amp; #quot;Go#quot;"] --> b["1 &amp;lt; 2"] --> c["`**Pay** _now_`"]').nodes
  assert.deepEqual([a.label, b.label, c.label], ['C# & "Go"', '1 &lt; 2', 'Pay now'])
})

for (const [what, label] of [
  ['a null character', 'x#0;'],
  ['a null character beside a written replacement mark', '\ufffd #0;'],
  ['half of a pair', 'x#55357;'],
  ['a line break', 'x#10;y'],
  ['a control character past the first set', 'x#128;'],
])
  test('an entity for ' + what + ' is refused', () =>
    assert.equal(problem(`flowchart LR\na["${label}"]`)[0], 'E_SYNTAX'))

test('the replacement mark can be written by its number', () => {
  assert.equal(view('a["x #65533; &#xFFFD;"]').nodes[0].label, 'x \ufffd \ufffd')
})

test('links between the same parts are numbered, and a written ID is kept', () => {
  const ids = (graph) => view(graph).edges.map(({ id }) => id)
  assert.deepEqual(ids('a --> b\na e1@--> b\na --> b'), ['a>b', 'e1', 'a>b#3'])
  // A written ID can't pass for one made from the link's parts.
  assert.deepEqual(ids('a --> b\nc a>b@--> d'), ['a>b', 'a%3Eb'])
  // Mermaid gives the second link a generated ID.
  assert.deepEqual(ids('a e1@--> b\nb e1@--> c'), ['e1', 'b>c'])
})

test('a rename keeps the ID an author gave a link', () => {
  const markdown = '```mermaid\nflowchart LR\na[Shop] e1@--> b[Bank]\nb --> c[Ledger]\n%%@relay 1\n```\n'
  const part = { root: 0, view: 'diagram', id: 'b' }
  const renamed = value(renamePart(value(compileDocument(markdown)), part, 'bank')).markdown
  const [{ edges }] = value(compileDocument(renamed)).roots[0].views
  assert.deepEqual(edges.map(({ id }) => id), ['e1', 'bank>c'])
})

const story = (...commands) => 'a --> b\nb e2@--> a\nb --> c\n%%@relay 1\n%%@step pay "Pay"\n' + commands.join('\n')
const sends = (parsed) =>
  parsed.story.steps[0].timed[0].transfers.map(({ key, reverse, label }) => [key, reverse, label])

test('a send picks its link with via, in either direction', () => {
  assert.deepEqual(sends(view(story('%%@send a -> b "Out"', '%%@send a -> b via e2 "Back way" blocked'))), [
    ['a>b', false, 'Out'],
    ['e2', true, 'Back way'],
  ])
  assert.deepEqual(sends(view(story('%%@send a -> b "via"'))), [['a>b', false, 'via']])
})

test('via takes only a name an author gave the link, and says which ones would work', () => {
  const at = (command) => problem('flowchart LR\n' + story(command))
  assert.deepEqual(at('%%@send a -> b via nope'), ['E_REFERENCE', 'nope', ['e2']])
  assert.deepEqual(at('%%@send a -> b via "a>b"'), ['E_REFERENCE', '"a>b"', ['e2']])
  const unnamed = parse('flowchart LR\n' + story('%%@send b -> c via e2')).diagnostics[0]
  assert.deepEqual([unnamed.code, unnamed.expected], ['E_REFERENCE', undefined])
  assert.match(unnamed.repair, /b \w+@--> c/)
  assert.equal(at('%%@send a -> b via e2\n%%@send b -> a via e2')[0], 'E_CONFLICT')
})

test('front matter names a diagram, and what Relay leaves out is reported once', () => {
  const source =
    '---\ntitle: Paying\nconfig:\n  theme: dark\nother: 1\n---\n%%{init: {"theme": "dark"}}%%\n%%{init: {}}%%\nflowchart LR\na --> b\n'
  const { roots, diagnostics } = value(compileDocument('```mermaid\n' + source + '```\n'))
  assert.equal(roots[0].views[0].title, 'Paying')
  assert.deepEqual(
    diagnostics.map(({ code, severity, range }) => [code, severity, range.line]),
    [
      ['W_IGNORED', 'warning', 4],
      ['W_IGNORED', 'warning', 8],
    ],
  )
  const named = value(parse('---\ntitle: Paying\n---\nflowchart LR\na\n%%@relay 1\n%%@view shop "Shop"'))
  assert.equal(named.title, 'Shop')
})

test('a title is text, whatever marks it has', async () => {
  for (const [written, title] of [
    ['Pay *now*', 'Pay *now*'],
    ['my__title', 'my__title'],
    ['Use `npm ci`', 'Use `npm ci`'],
    ['A > B', 'A > B'],
    ['"R&amp;D <b>"', 'R&amp;D <b>'],
    ['"one\\ttwo"', 'one two'],
  ]) {
    const markdown = '```mermaid\n---\ntitle: ' + written + '\n---\nflowchart LR\na --> b\n```\n'
    const { roots } = value(await prepareDocument(markdown, { plain: true, strict: true }))
    assert.equal(roots[0].views[0].scene.title, title)
    assert.ok(!roots[0].html.includes('<b>'))
  }
})

test('broken front matter and a title Relay can’t show are refused where they are', () => {
  assert.equal(problem('---\ntitle: "Pay\\nnow"\n---\nflowchart LR\na')[0], 'E_UNSUPPORTED')
  assert.deepEqual(problem('---\ntitle: [\n---\nflowchart LR\na')[0], 'E_SYNTAX')
  const long = 'x'.repeat(81)
  assert.deepEqual(problem('---\ntitle: ' + long + '\n---\nflowchart LR\na'), ['E_LIMIT', long])
})

test('parts keep the order they are written in, whatever they are called', () => {
  const ids = ['2', '1', '__proto__', 'constructor', 'é']
  assert.deepEqual(view(ids.join(' --> ')).nodes.map(({ id }) => id), ids)
})

test('several parts at once count toward the limit on links', () => {
  const many = Array.from({ length: 17 }, (_, i) => 'a' + i).join(' & ')
  for (const link of ['-->', '~~~'])
    assert.equal(problem('flowchart LR\n' + many + ' ' + link + ' b & c & d & e & f & g')[0], 'E_LIMIT', link)
})

test('a command names a part with other characters in quotes, and says so when they are missing', () => {
  const graph = 'flowchart LR\npay/v2 --> db\n%%@relay 1\n%%@kind '
  assert.equal(value(parse(graph + '"pay/v2" gateway')).nodes[0].kind, 'gateway')
  const refused = parse(graph + 'pay/v2 gateway').diagnostics[0]
  assert.equal(refused.code, 'E_SYNTAX')
  assert.match(refused.repair, /"pay\/v2"/)
})

test('a Markdown label full of open brackets takes about as long to read as a plain one', () => {
  const brackets = '['.repeat(32000)
  const fastest = (label) =>
    Math.min(
      ...[1, 2, 3].map(() => {
        const started = performance.now()
        assert.equal(problem('flowchart LR\na[' + label + ']')[0], 'E_LIMIT')
        return performance.now() - started
      }),
    )
  const plain = fastest('"' + brackets + '"')
  const markdown = fastest('"`' + brackets + '`"')
  assert.ok(markdown < plain * 50, markdown + ' ms against ' + plain + ' ms')
})
